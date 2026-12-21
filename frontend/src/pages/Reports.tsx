import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowUpRight, Flag } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Heading, Loading, Problem, Pager, Empty } from '@/components/Common'
import { date, useData, type Workspace, type Page } from '@/lib/api'

const EvaluationChart = lazy(() => import('./EvaluationChart'))

type Event = {
  id: string
  action: string
  actor: string
  environmentId?: string
  timestamp: string
  resource: string
  beforeValue: unknown
  afterValue: unknown
}
type Stats = {
  total: number
  enabled: number
  gradual: number
  days: { day: string; enabled: number; disabled: number }[]
}
function Timeline({ space, full = false }: { space: Workspace; full?: boolean }) {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState(false)
  const data = useData<Page<Event>>(
    space.base +
      '/audit?page=' +
      page +
      '&limit=' +
      (full ? 12 : 5) +
      (filter ? '&environmentId=' + space.env.id : ''),
  )
  return (
    <div className="stack">
      <div className="row spread">
        {full ? (
          <label className="row">
            <input
              type="checkbox"
              checked={filter}
              onChange={(e) => {
                setFilter(e.target.checked)
                setPage(1)
              }}
            />
            {space.env.name} only
          </label>
        ) : (
          <>
            <h2>Recent activity</h2>
            <Link className="accent" to={space.link('audit')}>
              View all →
            </Link>
          </>
        )}
      </div>
      {data.error ? (
        <Problem error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <>
          {data.data.total ? (
            <div className="rows panel">
              {data.data.items.map((item) => {
                const target = (item.afterValue ?? item.beforeValue) as { name?: string }
                return (
                  <details key={item.id}>
                    <summary className="row">
                      <Activity size={16} className="accent" />
                      <span className="capitalize">{item.action.replace(/[._]/g, ' ')}</span>
                      <span className="muted">{target?.name ?? item.resource.slice(-8)}</span>
                      <span className="badge">
                        {space.project.environments.find((e) => e.id === item.environmentId)
                          ?.name ?? 'Project'}
                      </span>
                      <small className="ml-auto">{date(item.timestamp)} ＋</small>
                    </summary>
                    <pre>
                      {JSON.stringify(
                        {
                          ...item,
                          actor: item.actor === space.account.id ? space.account.name : item.actor,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                )
              })}
            </div>
          ) : (
            <Empty title="No activity yet">
              <p>Your release and API key changes will appear here.</p>
            </Empty>
          )}
          {full && <Pager data={data.data} change={setPage} />}
        </>
      )}
    </div>
  )
}
export default function Reports({ space, section }: { space: Workspace; section: string }) {
  const audit = section === 'audit',
    analytics = section === 'analytics'
  const report = useData<Stats>(
    audit ? '' : space.base + '/environments/' + space.env.id + '/overview',
  )
  if (audit)
    return (
      <div className="stack wide">
        <Heading
          title="Audit logs"
          info="Expand an event to inspect the actor and before and after values."
        />
        <Timeline space={space} full />
      </div>
    )
  if (report.error) return <Problem error={report.error} retry={report.refetch} />
  if (!report.data) return <Loading />
  const { total, enabled, gradual, days } = report.data
  const yes = days.reduce((n, d) => n + d.enabled, 0),
    no = days.reduce((n, d) => n + d.disabled, 0)
  const cards = analytics
    ? [
        ['Evaluations', yes + no],
        ['Enabled', yes],
        ['Disabled', no],
        ['Enabled rate', yes + no ? ((100 * yes) / (yes + no)).toFixed(1) + '%' : '—'],
      ]
    : [
        ['Projects', space.projectCount],
        ['Active flags', total],
        ['Enabled', enabled],
        ['Gradual rollouts', gradual],
      ]
  return (
    <div className="stack wide">
      <Heading
        title={analytics ? 'Analytics' : 'Overview'}
        info={
          space.project.name +
          ' / ' +
          space.env.name +
          ' · ' +
          (total - enabled) +
          ' disabled flags'
        }
      >
        <Button asChild size="sm">
          <Link to={space.link('flags')}>
            <Flag />
            Manage flags
            <ArrowUpRight />
          </Link>
        </Button>
      </Heading>
      <div className="metrics">
        {cards.map(([label, count]) => (
          <div className="panel" key={label}>
            <small>{label}</small>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <section className="panel stack">
        <div className="row spread">
          <h2>
            Evaluations <small>14 days · UTC</small>
          </h2>
          <div className="row">
            <span className="accent">{yes} enabled</span>
            <span className="muted">{no} disabled</span>
            <Button
              variant="ghost"
              size="sm"
              disabled={report.isFetching}
              onClick={() => void report.refetch()}
            >
              Refresh
            </Button>
          </div>
        </div>
        {yes + no ? (
          <Suspense fallback={<Loading />}>
            <EvaluationChart days={days} />
          </Suspense>
        ) : (
          <div className="empty">
            <h3>No evaluations yet</h3>
            <p>Connect an application to this environment or try the demo project.</p>
          </div>
        )}
        <small>
          Successful API decisions including store traffic. Excludes previews and fallbacks.
        </small>
      </section>
      {!analytics && <Timeline space={space} />}
    </div>
  )
}
