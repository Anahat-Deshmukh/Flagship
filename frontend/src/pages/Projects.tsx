import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Box, Plus, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal, Loading, Problem, Pager, Heading } from '@/components/Common'
import {
  api,
  projectPath,
  setupDemo,
  useAction,
  useData,
  type Account,
  type Project,
  type Page,
  type Workspace,
} from '@/lib/api'

export function DemoStart() {
  const action = useAction()
  const navigate = useNavigate()
  return (
    <section className="panel promo stack">
      <ShoppingBag size={25} />
      <h2>Orbit Store</h2>
      <p>
        Try four live flags in your own demo project. Switch shoppers and see the checkout change
        with each release.
      </p>
      <Button
        size="sm"
        disabled={action.pending}
        onClick={() =>
          action.run(setupDemo, 'Store connected', ({ project }) =>
            navigate(projectPath(project.id, 'demo')),
          )
        }
      >
        Open demo project <ArrowRight />
      </Button>
    </section>
  )
}
export function Projects({ space }: { space: Workspace | null }) {
  const [page, setPage] = useState(1)
  const data = useData<Page<Project>>('/projects?limit=9&page=' + page)
  const [editing, setEditing] = useState<Project | null>()
  const navigate = useNavigate()
  const action = useAction()
  return (
    <div className="stack wide">
      <Heading title="Projects" info="Separate releases and API keys for every application.">
        <Button size="sm" onClick={() => setEditing(null)}>
          <Plus />
          New project
        </Button>
      </Heading>
      {data.error ? (
        <Problem error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <>
          {!data.data.total && (
            <div className="panel stack">
              <Box className="accent" />
              <h2>Your first release starts here</h2>
              <p>
                Create a project to get Development, Staging and Production, or explore a working
                store below.
              </p>
            </div>
          )}
          <div className="cards">
            {data.data.items.map((p) => (
              <section className="panel stack" key={p.id}>
                <h2>{p.name}</h2>
                <p>{p.description || p.environments.length + ' environments'}</p>
                <div className="row">
                  <Button variant="outline" size="sm" asChild>
                    <Link to={projectPath(p.id)}>
                      Open
                      <ArrowRight />
                    </Link>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    className="danger"
                    variant="ghost"
                    disabled={action.pending}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Archive ' +
                            p.name +
                            '? All evaluations will stop and this project will be hidden.',
                        )
                      )
                        void action.run(
                          () => api('/projects/' + p.id + '/archive', { version: p.version }),
                          'Project archived',
                          () => {
                            setPage(1)
                            if (space?.project.id === p.id) navigate('/app/projects')
                          },
                        )
                    }}
                  >
                    Archive
                  </Button>
                </div>
              </section>
            ))}
          </div>
          <Pager data={data.data} change={setPage} />
        </>
      )}
      <DemoStart />
      {editing !== undefined && (
        <Modal title={editing ? 'Edit project' : 'New project'} close={() => setEditing(undefined)}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              const fields = Object.fromEntries(new FormData(event.currentTarget))
              void action.run(
                () =>
                  editing
                    ? api<{ project: Project }>(
                        '/projects/' + editing.id,
                        { ...fields, version: editing.version },
                        'PATCH',
                      )
                    : api<{ project: Project }>('/projects', fields),
                editing ? 'Project updated' : 'Project created',
                ({ project }) => {
                  setEditing(undefined)
                  if (!editing) navigate(projectPath(project.id, 'flags'))
                },
              )
            }}
          >
            <label>
              Project name
              <input
                name="name"
                placeholder="Storefront"
                required
                maxLength={80}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Description
              <textarea name="description" maxLength={500} defaultValue={editing?.description} />
            </label>
            {action.error && <p role="alert">{action.error}</p>}
            <Button disabled={action.pending}>{editing ? 'Save project' : 'Create project'}</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
export function Preferences({ account }: { account: Account }) {
  const action = useAction()
  return (
    <div className="stack wide">
      <Heading title="Settings" />
      <form
        className="panel stack narrow"
        onSubmit={(e) => {
          e.preventDefault()
          const name = new FormData(e.currentTarget).get('name')
          void action.run(() => api('/account', { name }, 'PATCH'), 'Profile updated')
        }}
      >
        <h2>Account</h2>
        <label>
          Display name
          <input name="name" required maxLength={80} defaultValue={account.name} />
        </label>
        <label>
          Email
          <input readOnly value={account.email} />
        </label>
        <Button size="sm" disabled={action.pending}>
          Save profile
        </Button>
      </form>
    </div>
  )
}
export function Environments({ space }: { space: Workspace }) {
  const { project, base } = space
  const action = useAction()
  return (
    <div className="stack wide">
      <Heading
        title="Environments"
        info="Each environment has its own keys and release settings."
      />
      <div className="panel rows">
        {project.environments.map((e) => (
          <div className="row spread" key={e.id}>
            <div>
              <h3>{e.name}</h3>
              <code>{e.id}</code>
            </div>
            <Link className="accent" to={projectPath(project.id, 'flags', e.id)}>
              View flags →
            </Link>
          </div>
        ))}
      </div>
      <form
        className="panel stack narrow"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          const fields = Object.fromEntries(new FormData(form))
          void action.run(
            () => api(base + '/environments', { ...fields, version: project.version }),
            'Environment created',
            () => form.reset(),
          )
        }}
      >
        <h2>Add environment</h2>
        <label>
          Name
          <input name="name" required maxLength={80} />
        </label>
        <label>
          Environment key
          <input
            name="key"
            required
            maxLength={48}
            placeholder="qa-west"
            pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*"
          />
        </label>
        <Button size="sm" disabled={action.pending}>
          Add environment
        </Button>
      </form>
    </div>
  )
}
