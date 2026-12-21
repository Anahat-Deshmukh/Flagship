import { lazy, Suspense, useEffect, useState, useCallback, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  BookOpen,
  Boxes,
  ChartNoAxesCombined,
  CheckCircle2,
  Flag,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Loading, Problem } from '@/components/Common'
import {
  api,
  Notices,
  projectPath,
  useData,
  type Account,
  type Page,
  type Project,
  type Workspace,
} from '@/lib/api'
import { Projects, Preferences, Environments, DemoStart } from './Projects'

const Flags = lazy(() => import('./Flags'))
const Playground = lazy(() => import('./Playground'))
const Reports = lazy(() => import('./Reports'))
const Store = lazy(() => import('./Store'))
const Keys = lazy(() => import('./Keys'))
const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['projects', 'Projects', FolderKanban],
  ['flags', 'Feature flags', Flag],
  ['environments', 'Environments', Boxes],
  ['playground', 'Playground', SlidersHorizontal],
  ['analytics', 'Analytics', ChartNoAxesCombined],
  ['audit', 'Audit logs', Activity],
  ['keys', 'API keys', KeyRound],
  ['demo', 'Live demo', ShoppingBag],
  ['settings', 'Settings', Settings],
] as const

export default function Console() {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const [notice, setNotice] = useState<{ text: string; failed?: boolean }>()
  const notify = useCallback((text: string, failed?: boolean) => setNotice({ text, failed }), [])
  useEffect(() => {
    function expire() {
      cache.clear()
      navigate(location.pathname === '/app/demo' ? '/login?demo=1' : '/login?expired=1', {
        replace: true,
      })
    }
    window.addEventListener('session-expired', expire)
    return () => window.removeEventListener('session-expired', expire)
  }, [cache, navigate])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(undefined), 4800)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const account = useData<{ account: Account }>('/account')
  if (account.isError)
    return (
      <main className="wrap py-20">
        <Problem error={account.error} retry={account.refetch} />
        <Link to="/login">Sign in</Link>
      </main>
    )
  if (!account.data)
    return (
      <main className="wrap py-20">
        <Loading />
      </main>
    )
  return (
    <Notices.Provider value={notify}>
      <Shell account={account.data.account} />
      {notice && (
        <div
          className={'toast ' + (notice.failed ? 'bad' : '')}
          role={notice.failed ? 'alert' : 'status'}
        >
          {!notice.failed && <CheckCircle2 size={17} />}
          {notice.text}
        </div>
      )}
    </Notices.Provider>
  )
}

function Shell({ account }: { account: Account }) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const { section = 'overview' } = useParams()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const [logoutError, setError] = useState('')
  const all = useData<Page<Project>>('/projects?limit=100')
  const selected = /^[a-f0-9]{24}$/.test(params.get('p') ?? '') ? params.get('p') : null
  const other = useData<{ project: Project }>(
    selected && all.data && !all.data.items.some((p) => p.id === selected)
      ? '/projects/' + encodeURIComponent(selected)
      : '',
  )
  const items = all.data?.items ?? []
  const project = selected
    ? (items.find((p) => p.id === selected) ?? other.data?.project)
    : items[0]
  const env =
    project?.environments.find((e) => e.id === params.get('e')) ?? project?.environments[0]
  const link = (page: string, flag?: string) => projectPath(project?.id ?? '', page, env?.id, flag)
  const flag = /^[a-f0-9]{24}$/.test(params.get('f') ?? '') ? params.get('f')! : ''
  const space =
    project && env
      ? {
          account,
          env,
          project,
          link,
          projectCount: all.data?.total ?? 0,
          base: '/projects/' + project.id,
        }
      : null
  let content: ReactNode
  if (all.error) content = <Problem error={all.error} retry={all.refetch} />
  else if (!all.data || (other.isFetching && !project)) content = <Loading />
  else if (section === 'settings') content = <Preferences account={account} />
  else if (section === 'projects') content = <Projects space={space} />
  else if (section === 'demo' && !project?.demo) content = <DemoStart />
  else if (!space) content = <Projects space={null} />
  else content = <Section section={section} space={space} flag={flag} />
  return (
    <div
      className={'console shell ' + (compact ? 'compact ' : '') + (open ? 'opened' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      {open && (
        <button className="scrim" aria-label="Dismiss menu" onClick={() => setOpen(false)} />
      )}
      <aside>
        <div className="brand">
          <Link to="/" aria-label="Flagship home">
            <img src="/flagship.svg" width="27" alt="" />
            <span>Flagship</span>
          </Link>
          <Button
            size="icon"
            variant="ghost"
            className="mobile"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>
        <nav aria-label="Workspace">
          {sections.map(([path, label, Icon], i) => (
            <Link
              key={path}
              className={i === 5 || i === 8 ? 'separate' : ''}
              title={label}
              to={link(path)}
              aria-current={section === path ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </Link>
          ))}
          <Link to="/docs" title="Developer docs">
            <BookOpen size={17} />
            <span>Developer docs</span>
          </Link>
        </nav>
        <div className="identity">
          <Link to={link('settings')} title={account.email}>
            <b>{account.name.slice(0, 1).toUpperCase()}</b>
            <span>
              {account.name}
              <small>{account.email}</small>
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              try {
                await api('/auth/logout', {})
                cache.clear()
                navigate('/login', { replace: true })
              } catch {
                setError('Sign out failed. Please try again.')
              }
            }}
          >
            <LogOut />
          </Button>
        </div>
      </aside>
      <div className="work">
        <header className="bar">
          <Button
            size="icon"
            variant="ghost"
            className="mobile"
            aria-label="Open navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="desktop"
            aria-label="Toggle sidebar"
            onClick={() => setCompact(!compact)}
          >
            <PanelLeft />
          </Button>
          {space ? (
            <>
              <select
                aria-label="Project"
                value={space.project.id}
                onChange={(e) => navigate(projectPath(e.target.value, section))}
              >
                {[...items, ...(other.data ? [other.data.project] : [])].map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="slash">/</span>
              <div className="env">
                <i className={space.env.key} />
                <select
                  aria-label="Environment"
                  value={space.env.id}
                  onChange={(e) =>
                    navigate(projectPath(space.project.id, section, e.target.value, flag))
                  }
                >
                  {space.project.environments.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <strong>Workspace</strong>
          )}
          <Link to="/docs" className="desktop navlink ml-auto">
            Documentation ↗
          </Link>
        </header>
        <main key={section + project?.id + env?.id + flag}>
          {logoutError && (
            <div className="problem" role="alert">
              {logoutError}
            </div>
          )}
          {other.error && <p className="problem">Project unavailable. Choose another project.</p>}
          <Suspense fallback={<Loading />}>{content}</Suspense>
        </main>
      </div>
    </div>
  )
}
function Section({ section, space, flag }: { section: string; space: Workspace; flag: string }) {
  switch (section) {
    case 'flags':
      return <Flags space={space} flagId={flag} />
    case 'environments':
      return <Environments space={space} />
    case 'playground':
      return <Playground space={space} flagId={flag} />
    case 'keys':
      return <Keys space={space} />
    case 'demo':
      return <Store space={space} />
    default:
      return <Reports space={space} section={section} />
  }
}
