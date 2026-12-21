import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Heading, Rollout, Loading, Problem, Empty, Pager } from '@/components/Common'
import {
  api,
  useData,
  type Workspace,
  type Flag,
  type Configuration,
  type Page,
  type Evaluation,
} from '@/lib/api'
type Result = Evaluation & {
  distribution: {
    enabled: number
    total: number
    buckets: { start: number; enabled: number; disabled: number }[]
  }
}
const reasons: Record<string, string> = {
  DISABLED: 'The switch is off.',
  ALLOWLIST: 'User explicitly allowed.',
  BLOCKLIST: 'User explicitly blocked.',
  TARGETING_RULE: 'First matching rule returned its value.',
  FALLBACK: 'Invalid or missing configuration. Using the default.',
  PERCENTAGE_ROLLOUT: 'The stable user bucket determines eligibility.',
}

export default function Playground({ space, flagId }: { space: Workspace; flagId: string }) {
  const [page, setPage] = useState(1)
  const navigate = useNavigate()
  const result = useData<Page<Flag>>(
    space.base + '/flags?limit=100&environmentId=' + space.env.id + '&page=' + page,
  )
  const selected = useData<{ flag: Flag }>(
    flagId ? space.base + '/flags/' + encodeURIComponent(flagId) : '',
  )
  if (result.error || selected.error)
    return (
      <Problem
        error={(result.error ?? selected.error)!}
        retry={() => {
          void result.refetch()
          if (flagId) void selected.refetch()
        }}
      />
    )
  if (!result.data || (flagId && !selected.data)) return <Loading />
  const flags = result.data.items
  const chosen = selected.data?.flag ?? flags[0]
  const config = chosen?.configurations.find((c) => c.environmentId === space.env.id)
  return (
    <div className="stack wide">
      <Heading
        title="Playground"
        info="Run the real evaluator on synthetic traffic. No edits or analytics are recorded."
      />
      {chosen && config && !chosen.archived ? (
        <>
          <label>
            Feature flag
            <select
              value={chosen.id}
              onChange={(e) => navigate(space.link('playground', e.target.value))}
            >
              {(flags.some((f) => f.id === chosen.id) ? flags : [chosen, ...flags]).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <Pager data={result.data} change={setPage} />
          <Simulation
            key={chosen.id + config.version}
            flag={chosen}
            config={config}
            space={space}
          />
        </>
      ) : (
        <Empty title="Choose an active flag">
          <a className="accent" href={space.link('flags')}>
            Manage flags →
          </a>
        </Empty>
      )}
    </div>
  )
}

function Simulation({
  space,
  flag,
  config,
}: {
  space: Workspace
  flag: Flag
  config: Configuration
}) {
  const [rollout, setRollout] = useState(config.rollout)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<Result>()
  const d = result?.distribution
  const max = Math.max(1, ...(d?.buckets.map((b) => b.enabled + b.disabled) ?? []))
  return (
    <div className="split">
      <form
        className="panel stack"
        onChange={() => setResult(undefined)}
        onSubmit={async (e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          setRunning(true)
          setError('')
          setResult(undefined)
          try {
            const attributes = JSON.parse(String(fields.get('attributes')))
            setResult(
              await api<Result>(
                space.base + '/flags/' + flag.id + '/environments/' + space.env.id + '/preview',
                {
                  userId: fields.get('userId'),
                  attributes,
                  rollout,
                  sampleSize: Number(fields.get('sample')),
                  defaultValue: config.fallbackValue,
                },
              ),
            )
          } catch (e) {
            setError(
              e instanceof SyntaxError ? 'Attributes must be valid JSON.' : (e as Error).message,
            )
          } finally {
            setRunning(false)
          }
        }}
      >
        <div className="row spread">
          <h2>Evaluation context</h2>
          <span className="badge">{config.enabled ? 'Enabled' : 'Disabled'}</span>
        </div>
        <fieldset className="stack" disabled={running}>
          <label>
            User ID
            <input name="userId" required maxLength={128} defaultValue="mia" />
          </label>
          <label>
            Attributes (JSON)
            <textarea
              name="attributes"
              rows={4}
              className="mono"
              defaultValue={'{\n  "plan": "pro"\n}'}
            />
          </label>
          <Rollout value={rollout} change={setRollout} />
          <label>
            Sample size
            <select name="sample" defaultValue="1000">
              {[100, 1000, 10000].map((n) => (
                <option key={n} value={n}>
                  {n.toLocaleString('en-US')} users
                </option>
              ))}
            </select>
          </label>
          <small>
            All sampled users share these attributes. Saved switches, lists and rules still take
            priority.
          </small>
          {error && (
            <p role="alert" className="problem">
              {error}
            </p>
          )}
          <Button disabled={running}>
            <Play />
            {running ? 'Evaluating…' : 'Evaluate'}
          </Button>
        </fieldset>
      </form>
      {result && d ? (
        <section className="panel stack" aria-live="polite">
          <div className="row spread">
            <h2>Decision</h2>
            <span className="badge">Simulation</span>
          </div>
          <strong className={'decision ' + (result.value ? 'ok' : '')}>
            {String(result.value)}
          </strong>
          <code>{result.reason}</code>
          <p>{reasons[result.reason]}</p>
          <div className="row spread">
            <span>
              Bucket <b>{result.bucket ?? 'Skipped'}</b>
            </span>
            <span>Version {result.version ?? '—'}</span>
          </div>
          <hr />
          <h3>Simulated cohort</h3>
          <div className="row spread">
            <span className="accent">{d.enabled} enabled</span>
            <span>{d.total - d.enabled} disabled</span>
          </div>
          <div className="track large">
            <span style={{ width: (100 * d.enabled) / d.total + '%' }} />
          </div>
          {d.buckets.some((b) => b.enabled + b.disabled > 0) ? (
            <>
              <div className="histogram">
                {d.buckets.map((b) => (
                  <div
                    tabIndex={0}
                    key={b.start}
                    aria-label={
                      b.start +
                      ' to ' +
                      (b.start + 499) +
                      ', ' +
                      b.enabled +
                      ' enabled, ' +
                      b.disabled +
                      ' disabled'
                    }
                    data-label={
                      b.start +
                      '–' +
                      (b.start + 499) +
                      ' · ' +
                      b.enabled +
                      ' on / ' +
                      b.disabled +
                      ' off'
                    }
                  >
                    <b style={{ height: (b.disabled / max) * 100 + '%' }} />
                    <i style={{ height: (b.enabled / max) * 100 + '%' }} />
                  </div>
                ))}
              </div>
              <small>0 – 9,999 · Hover or focus a bar to inspect bucket totals.</small>
            </>
          ) : (
            <small>The entire cohort was decided before bucketing.</small>
          )}
        </section>
      ) : (
        <Empty title="Ready to evaluate">
          <p>See the returned value, reason and bucket distribution here.</p>
        </Empty>
      )}
    </div>
  )
}
