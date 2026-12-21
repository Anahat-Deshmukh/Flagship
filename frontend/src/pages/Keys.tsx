import { useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, Heading, Loading, Modal, Pager, Problem, confirmChange } from '@/components/Common'
import { api, useData, useAction, date, type Workspace, type Page } from '@/lib/api'
type Key = {
  id: string
  prefix: string
  name: string
  createdAt: string
  revokedAt: string | null
  demo?: boolean
}
export default function Keys({ space }: { space: Workspace }) {
  const [page, setPage] = useState(1)
  const [secret, setSecret] = useState('')
  const [copy, setCopy] = useState('')
  const action = useAction()
  const path = space.base + '/environments/' + space.env.id + '/keys'
  const data = useData<Page<Key>>(path + '?limit=10&page=' + page)
  const production = space.env.key === 'production'
  function issue(name: string, key?: Key) {
    if (
      key
        ? !window.confirm(
            'Rotate ' +
              key.name +
              ' in ' +
              space.env.name +
              '? Its current key will immediately stop working.',
          )
        : !confirmChange('Issue a key', production)
    )
      return
    void action.run(
      () =>
        api<{ secret: string }>(key ? path + '/' + key.id + '/rotate' : path, {
          ...(key ? {} : { name }),
          confirmProduction: production,
        }),
      '',
      (res) => {
        setPage(1)
        setSecret(res.secret)
        setCopy('')
      },
    )
  }
  return (
    <div className="stack wide">
      <Heading
        title="API keys"
        info={
          'Server-side evaluation access for ' + space.env.name + '. Keep keys out of browser code.'
        }
      />
      <form
        className="panel row"
        onSubmit={(e) => {
          e.preventDefault()
          issue(String(new FormData(e.currentTarget).get('name')))
        }}
      >
        <input
          aria-label="Key name"
          name="name"
          placeholder="Key name, e.g. billing service"
          maxLength={80}
          required
        />
        <Button size="sm" disabled={action.pending}>
          <KeyRound />
          Create key
        </Button>
      </form>
      {data.error ? (
        <Problem error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <>
          {data.data.total ? (
            <div className="panel rows">
              {data.data.items.map((k) => (
                <div className="row spread" key={k.id}>
                  <div>
                    <h3>
                      {k.name}{' '}
                      <span className={'badge ' + (!k.revokedAt ? 'green' : '')}>
                        {k.revokedAt ? 'Revoked' : 'Active'}
                      </span>
                    </h3>
                    <code>{k.prefix}…</code> <small> · {date(k.createdAt)}</small>
                  </div>
                  {!k.revokedAt && (
                    <div className="row">
                      {!k.demo && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={action.pending}
                          onClick={() => issue(k.name, k)}
                        >
                          Rotate
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        className="danger"
                        size="sm"
                        disabled={action.pending}
                        onClick={() => {
                          if (
                            window.confirm(
                              'Revoke ' +
                                k.name +
                                ' in ' +
                                space.env.name +
                                '? This cannot be undone.',
                            )
                          )
                            void action.run(
                              () =>
                                api(path + '/' + k.id + '/revoke', {
                                  confirmProduction: production,
                                }),
                              'Key revoked',
                            )
                        }}
                      >
                        Revoke
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty title="No API keys yet">
              <p>Create a key to connect a server to this environment.</p>
            </Empty>
          )}
          <Pager data={data.data} change={setPage} />
        </>
      )}
      {secret && (
        <Modal title="Save your key now" close={() => setSecret('')}>
          <div className="stack">
            <p>This secret is shown only once. Save it in your server’s secret store.</p>
            <code className="secret">{secret}</code>
            <div className="row spread">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(secret)
                    setCopy('Copied')
                  } catch {
                    setCopy('Select and copy the key manually.')
                  }
                }}
              >
                <Copy />
                {copy || 'Copy key'}
              </Button>
              <Button size="sm" onClick={() => setSecret('')}>
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
