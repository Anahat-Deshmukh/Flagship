import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Headphones, RotateCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Heading, Loading, Problem } from '@/components/Common'
import { api, useAction, projectPath, type Workspace, type Evaluation } from '@/lib/api'

type Shop = {
  flags: Evaluation[]
  context: { userId: string; attributes: { plan: string; country: string } }
}
export default function Store({ space }: { space: Workspace }) {
  const [shopper, setShopper] = useState('mia')
  const action = useAction()
  const client = useQueryClient()
  const path = space.base + '/demo'
  const env = space.project.environments.find((e) => e.key === 'development')!
  const store = useQuery({
    queryKey: ['shop', path, shopper],
    queryFn: async ({ signal }) => {
      const result = await api<Shop>(path, { shopper }, 'POST', signal)
      // A successful store visit increments Development counters even without a flag edit.
      void client.invalidateQueries({
        queryKey: ['management', space.base + '/environments/' + env.id + '/overview'],
      })
      return result
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  })
  const active = (key: string) => store.data?.flags.find((f) => f.flagKey === key)?.value === true
  const modern = active('new-checkout')
  return (
    <div className="stack wide">
      <Heading
        title="Live demo"
        info="Orbit Store always uses Development. Change its flags and refresh to see real API decisions."
      >
        <Button asChild size="sm" variant="outline">
          <Link to={projectPath(space.project.id, 'flags', env.id)}>Edit store flags</Link>
        </Button>
      </Heading>
      <div className="row spread">
        <div className="row">
          <label htmlFor="shopper">Shopper</label>
          <select id="shopper" value={shopper} onChange={(e) => setShopper(e.target.value)}>
            <option value="mia">Mia · Free</option>
            <option value="theo">Theo · Pro</option>
            <option value="june">June · Beta</option>
          </select>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={store.isFetching}
          onClick={() => void store.refetch()}
        >
          <RotateCw />
          Refresh store
        </Button>
      </div>
      {store.error ? (
        <>
          <Problem error={store.error} retry={store.refetch} />
          <Button
            disabled={action.pending}
            onClick={() => {
              if (window.confirm('Replace the store’s Development key?'))
                void action.run(
                  () => api(path + '/connect', {}),
                  'Store reconnected',
                  () => void store.refetch(),
                )
            }}
          >
            Reconnect store
          </Button>
        </>
      ) : !store.data ? (
        <Loading />
      ) : (
        <>
          <div className={active('dark-mode') ? 'shop night' : 'shop'}>
            <div className="row spread">
              <h2>◒ orbit / audio</h2>
              <span>Shopper · {store.data.context.userId}</span>
            </div>
            <div className="storebody">
              <div className="art">
                <Headphones strokeWidth={1.2} />
                <b>01</b>
              </div>
              <div className="stack">
                {active('beta-search') && (
                  <span className="row">
                    <Sparkles size={16} /> Beta collection
                  </span>
                )}
                <h2>Studio One</h2>
                <span>Over-ear headphones · Graphite</span>
                <strong>$149.00</strong>
                <div className={'receipt ' + (modern ? 'modern' : '')}>
                  <h3>{modern ? 'Express checkout' : 'Classic checkout'}</h3>
                  {modern ? (
                    <span>Saved address · Free delivery</span>
                  ) : (
                    <>
                      <div>Standard delivery · 5 days</div>
                      <div>Shipping · $8.00</div>
                    </>
                  )}
                  <div className="row spread">
                    <span>Order total</span>
                    <b>{modern ? '$149.00' : '$157.00'}</b>
                  </div>
                </div>
                {active('premium-reports') && (
                  <strong>Pro benefit unlocked · Studio sound profiles</strong>
                )}
              </div>
            </div>
          </div>
          <h2>Live decisions</h2>
          <div className="panel rows">
            {store.data.flags.map((f) => (
              <div className="row spread" key={f.flagKey}>
                <code>{f.flagKey}</code>
                <small>
                  {f.reason} · v{f.version ?? '—'}
                </small>
                <span className={'badge ' + (f.value ? 'green' : '')}>{String(f.value)}</span>
              </div>
            ))}
            {!store.data.flags.length && (
              <p>All demo flags are archived. The store is using defaults.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
