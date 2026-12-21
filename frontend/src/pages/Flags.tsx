import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Flag as FlagIcon, Plus, Search, ArrowLeft, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Modal,
  Loading,
  Problem,
  Pager,
  Heading,
  Toggle,
  Empty,
  Rollout,
  confirmChange,
} from '@/components/Common'
import {
  api,
  date,
  useAction,
  useData,
  type Flag,
  type Page,
  type Workspace,
  type Configuration,
} from '@/lib/api'
import { RuleEditor, type DraftRule, parseDrafts } from './RuleEditor'

function csv(text: string) {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
function Metadata({ space, flag, close }: { space: Workspace; flag?: Flag; close: () => void }) {
  const action = useAction()
  const navigate = useNavigate()
  return (
    <Modal title={flag ? 'Edit definition' : 'New flag'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const values = Object.fromEntries(new FormData(e.currentTarget))
          const fields = { ...values, tags: csv(String(values.tags)) }
          const root = space.base + '/flags'
          void action.run(
            () =>
              api<{ flag: Flag }>(
                flag ? root + '/' + flag.id : root,
                flag ? { ...fields, version: flag.version } : fields,
                flag ? 'PATCH' : 'POST',
              ),
            flag ? 'Definition updated' : 'Flag created',
            (result) => {
              close()
              if (!flag) navigate(space.link('flags', result.flag.id))
            },
          )
        }}
      >
        <label>
          Flag name
          <input
            name="name"
            required
            maxLength={200}
            defaultValue={flag?.name}
            placeholder="New checkout"
          />
        </label>
        {flag ? (
          <code>{flag.key}</code>
        ) : (
          <label>
            Flag key
            <input name="key" required maxLength={80} placeholder="new-checkout" />
            <small>
              Lowercase letters, digits and single separators. Permanent across environments.
            </small>
          </label>
        )}
        <label>
          Description
          <textarea name="description" maxLength={1000} defaultValue={flag?.description} />
        </label>
        <label>
          Tags
          <input name="tags" defaultValue={flag?.tags.join(', ')} placeholder="store, experiment" />
        </label>
        {action.error && <p role="alert">{action.error}</p>}
        <Button disabled={action.pending}>{flag ? 'Save definition' : 'Create flag'}</Button>
      </form>
    </Modal>
  )
}
export default function Flags({ space, flagId }: { space: Workspace; flagId: string }) {
  if (flagId) return <Detail space={space} id={flagId} />
  return <FlagList space={space} />
}
function FlagList({ space }: { space: Workspace }) {
  const { env, base, link } = space
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('newest')
  const [filter, setFilter] = useState('active')
  const [create, setCreate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search)
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [search])
  const params = new URLSearchParams({
    q,
    page: String(page),
    limit: '12',
    sort,
    environmentId: env.id,
    archived: String(filter === 'archived'),
  })
  if (filter === 'on' || filter === 'off') params.set('enabled', String(filter === 'on'))
  const list = useData<Page<Flag>>(base + '/flags?' + params)
  const action = useAction()
  function toggle(f: Flag, c: Configuration) {
    const prod = env.key === 'production'
    if (!confirmChange((c.enabled ? 'Disable ' : 'Enable ') + f.name, prod)) return
    void action.run(
      () =>
        api(
          base + '/flags/' + f.id + '/environments/' + env.id,
          { enabled: !c.enabled, version: c.version, confirmProduction: prod },
          'PATCH',
        ),
      'Flag updated',
    )
  }
  return (
    <div className="stack wide">
      <Heading title="Feature flags" info={'Manage releases in ' + env.name + '.'}>
        <Button size="sm" onClick={() => setCreate(true)}>
          <Plus />
          New flag
        </Button>
      </Heading>
      <div className="row filters">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search flags"
            placeholder="Search by name or key"
            value={search}
            maxLength={80}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter flags"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="active">All active</option>
          <option value="on">Enabled</option>
          <option value="off">Disabled</option>
          <option value="archived">Archived</option>
        </select>
        <select
          aria-label="Sort flags"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value)
            setPage(1)
          }}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="name">Name</option>
        </select>
      </div>
      {list.error ? (
        <Problem error={list.error} retry={list.refetch} />
      ) : !list.data ? (
        <Loading />
      ) : (
        <>
          {list.data.items.length ? (
            <section className="panel rows flags">
              <div className="flagline caption">
                <span>Flag</span>
                <span>Rollout</span>
                <span>Rules</span>
                <span>Status</span>
              </div>
              {list.data.items.map((f) => {
                const c = f.configurations[0]
                return (
                  <div className="flagline" key={f.id}>
                    <Link to={link('flags', f.id)} className="flagtitle">
                      <span className="flagicon">
                        <FlagIcon size={16} />
                      </span>
                      <span>
                        <strong>{f.name}</strong>
                        <code>{f.key}</code>
                      </span>
                    </Link>
                    <div>
                      {c ? (
                        <>
                          <span className="mono">{c.rollout}%</span>
                          <div className="track">
                            <span style={{ width: c.rollout + '%' }} />
                          </div>
                        </>
                      ) : (
                        'Missing'
                      )}
                    </div>
                    <span className="rulescount">{c?.rules.length ?? 0}</span>
                    {f.archived ? (
                      <Link to={link('flags', f.id)} className="accent">
                        Restore
                      </Link>
                    ) : (
                      c && (
                        <Toggle
                          label={f.name}
                          on={c.enabled}
                          change={() => toggle(f, c)}
                          disabled={action.pending}
                        />
                      )
                    )}
                  </div>
                )
              })}
            </section>
          ) : (
            <Empty
              title={q || filter !== 'active' ? 'No matching flags' : 'Create your first flag'}
            >
              <p>
                {q || filter !== 'active'
                  ? 'Adjust the search or filter.'
                  : 'Flags start disabled in every environment.'}
              </p>
            </Empty>
          )}
          <Pager data={list.data} change={setPage} />
        </>
      )}
      {create && <Metadata space={space} close={() => setCreate(false)} />}
    </div>
  )
}
function Detail({ space, id }: { space: Workspace; id: string }) {
  const [edit, setEdit] = useState(false)
  const { base, env, link, project } = space
  const action = useAction()
  const path = base + '/flags/' + encodeURIComponent(id)
  const data = useData<{ flag: Flag }>(path)
  const navigate = useNavigate()
  if (data.error) return <Problem error={data.error} retry={data.refetch} />
  if (!data.data) return <Loading />
  const f = data.data.flag
  const config = f.configurations.find((c) => c.environmentId === env.id)
  const url = path + '/environments/' + env.id
  const operation = f.archived ? 'Restore' : 'Archive'
  const prod = f.configurations.some(
    (c) =>
      c.enabled &&
      project.environments.some((e) => e.id === c.environmentId && e.key === 'production'),
  )
  return (
    <div className="stack wide">
      <Link className="row navlink" to={link('flags')}>
        <ArrowLeft size={15} /> Feature flags
      </Link>
      <Heading title={f.name} info={f.description}>
        {!f.archived && (
          <div className="row">
            <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
              Edit definition
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to={link('playground', id)}>
                <SlidersHorizontal />
                Playground
              </Link>
            </Button>
          </div>
        )}
      </Heading>
      <div className="row">
        <code>{f.key}</code>
        {f.tags.map((tag) => (
          <span className="badge" key={tag}>
            {tag}
          </span>
        ))}
        <small>Created {date(f.createdAt)}</small>
      </div>
      {!f.archived && config && (
        <>
          <Editor key={config.version} c={config} path={url} space={space} />
          <History space={space} path={url} c={config} />
        </>
      )}
      {!config && <p className="problem">Configuration missing.</p>}
      <section className="panel row spread">
        <p>
          {f.archived
            ? 'This key is reserved. Restore it to resume evaluation.'
            : 'Archiving stops evaluation in every environment.'}
        </p>
        <Button
          size="sm"
          variant="outline"
          className={f.archived ? '' : 'danger'}
          disabled={action.pending}
          onClick={() => {
            if (
              !window.confirm(
                operation +
                  ' ' +
                  f.name +
                  ' in all environments' +
                  (prod ? ', including Production' : '') +
                  '?',
              )
            )
              return
            void action.run(
              () =>
                api(path + '/' + operation.toLowerCase(), {
                  version: f.version,
                  confirmProduction: prod,
                }),
              operation + ' complete',
              () => navigate(link('flags')),
            )
          }}
        >
          {operation} flag
        </Button>
      </section>
      {edit && <Metadata space={space} flag={f} close={() => setEdit(false)} />}
    </div>
  )
}

function Editor({ c, path, space }: { c: Configuration; path: string; space: Workspace }) {
  const [enabled, setEnabled] = useState(c.enabled)
  const [rollout, setRollout] = useState(c.rollout)
  const [rules, setRules] = useState<DraftRule[]>(() =>
    c.rules.map((r) => ({ ...r, operand: JSON.stringify(r.operand) })),
  )
  const action = useAction()
  const production = space.env.key === 'production'
  return (
    <form
      className="stack wide"
      onSubmit={(e) => {
        e.preventDefault()
        const values = new FormData(e.currentTarget)
        if (!confirmChange('Save changes to this flag', production)) return
        void action.run(
          () =>
            api(
              path,
              {
                rollout,
                enabled,
                rules: parseDrafts(rules),
                version: c.version,
                allowlist: String(values.get('allowlist')).split(/\r?\n/).filter(Boolean),
                blocklist: String(values.get('blocklist')).split(/\r?\n/).filter(Boolean),
                onValue: values.get('onValue') === 'true',
                offValue: values.get('offValue') === 'true',
                fallbackValue: values.get('fallbackValue') === 'true',
                confirmProduction: production,
              },
              'PATCH',
            ),
          'Release settings saved',
        )
      }}
    >
      <div className="split">
        <section className="panel stack">
          <div className="row spread">
            <h2>
              {space.env.name} <small>v{c.version}</small>
            </h2>
            <span className="row">
              {enabled ? 'Enabled' : 'Disabled'}
              <Toggle label="Enable flag" on={enabled} change={() => setEnabled(!enabled)} />
            </span>
          </div>
          <Rollout value={rollout} change={setRollout} />
          <div className="row values">
            {(['onValue', 'offValue', 'fallbackValue'] as const).map((key, i) => (
              <label key={key}>
                {['On value', 'Off value', 'Playground fallback'][i]}
                <select name={key} defaultValue={String(c[key])}>
                  <option>true</option>
                  <option>false</option>
                </select>
              </label>
            ))}
          </div>
        </section>
        <section className="panel stack">
          <h2>Explicit users</h2>
          <label>
            Allowlist
            <textarea
              rows={2}
              name="allowlist"
              defaultValue={c.allowlist.join('\n')}
              placeholder="mia"
            />
          </label>
          <label>
            Blocklist
            <textarea
              rows={2}
              name="blocklist"
              defaultValue={c.blocklist.join('\n')}
              placeholder="june"
            />
          </label>
          <small>One ID per line. Spaces count. The blocklist wins.</small>
        </section>
      </div>
      <RuleEditor rules={rules} change={setRules} />
      <div className="row spread">
        <small>Saving creates a new version in {space.env.name}.</small>
        <Button disabled={action.pending}>Save changes</Button>
      </div>
    </form>
  )
}
function History({ path, c, space }: { path: string; c: Configuration; space: Workspace }) {
  const [page, setPage] = useState(1)
  const action = useAction()
  const production = space.env.key === 'production'
  const history = useData<Page<Configuration & { supersededAt: string }>>(
    path + '/history?limit=5&page=' + page,
  )
  return (
    <section className="panel stack">
      <h2>Version history</h2>
      {history.error ? (
        <Problem error={history.error} retry={history.refetch} />
      ) : !history.data ? (
        <Loading />
      ) : (
        <>
          {!history.data.total && <p>Past versions will appear after your first edit.</p>}
          {history.data.items.map((old) => (
            <div className="row spread" key={old.version}>
              <details>
                <summary>
                  v{old.version} · {old.enabled ? 'On' : 'Off'} · {old.rollout}% ·{' '}
                  {date(old.supersededAt)}
                </summary>
                <pre>{JSON.stringify(old, null, 2)}</pre>
              </details>
              <Button
                variant="outline"
                size="sm"
                disabled={action.pending}
                onClick={() => {
                  if (
                    !window.confirm(
                      'Restore v' + old.version + ' in ' + space.env.name + ' as a new version?',
                    )
                  )
                    return
                  void action.run(
                    () =>
                      api(path + '/rollback', {
                        version: c.version,
                        targetVersion: old.version,
                        confirmProduction: production,
                      }),
                    'Version restored',
                    () => setPage(1),
                  )
                }}
              >
                Restore v{old.version}
              </Button>
            </div>
          ))}
          <Pager data={history.data} change={setPage} />
        </>
      )}
    </section>
  )
}
