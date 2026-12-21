import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

async function probe(signal: AbortSignal) {
  const response = await fetch('/api/ready', { signal, cache: 'no-store' })
  if (response.status === 503) {
    const { error } = await response.json()
    throw new Error(
      error?.code === 'TRANSACTIONS_REQUIRED' ? 'Replica set required' : 'Database unavailable',
    )
  }
  if (!response.ok || (await response.json()).status !== 'ready')
    throw new Error('Readiness check failed')
  return true
}

export default function Guide() {
  const status = useQuery({ queryKey: ['ready'], queryFn: ({ signal }) => probe(signal) })
  return (
    <main className="wrap">
      <article className="guide mx-auto max-w-2xl py-14">
        <Link className="navlink inline-flex items-center gap-2 text-sm" to="/">
          <ArrowLeft size={15} /> Overview
        </Link>
        <h1 className="mt-7 mb-5 text-4xl font-semibold tracking-tight">Get started</h1>
        <p>
          Try the{' '}
          <a href="/#demo" className="text-blue-400 underline">
            local flag preview
          </a>{' '}
          or run the stack from a clone. The management API stores accounts, projects and flags in
          MongoDB. The interactive preview stays local to your browser.
        </p>
        <h2>Connect your application</h2>
        <p>
          <Link className="accent" to="/app/projects">
            Open your projects
          </Link>{' '}
          and create a flag. Issue a key under API keys for the correct environment. Copy it once to
          your server's secret store. Use the workspace SDK from Node, with an HTTPS origin or local
          loopback.
        </p>
        <pre>{`import { createClient } from '@flagship/sdk'

const flags = createClient({
  apiKey: process.env.FLAGSHIP_API_KEY,
  baseUrl: process.env.FLAGSHIP_API_URL
})
const checkout = await flags.isEnabled(
  'new-checkout', { userId: 'mia' }, false
)
const values = await flags.evaluateAll({
  userId: 'theo', attributes: { plan: 'pro' }
})`}</pre>
        <p>
          For HTTP integration send a bearer key and JSON to <code>POST /api/v1/evaluate</code> or{' '}
          <code>POST /api/v1/evaluate/all</code>. Blocklists take priority over allowlists, then the
          first matching rule wins. The rollout decides the rest.
        </p>
        <h2>1. Install the workspaces</h2>
        <p>
          Use Node.js 24 and npm in the repository root. Copy the environment example only on first
          setup.
        </p>
        <pre>npm ci{'\n'}cp -n backend/.env.example backend/.env</pre>
        <h2>2. Configure the API</h2>
        <p>
          In backend/.env, set MONGODB_URI for a dedicated database on Atlas or a MongoDB replica
          set. Generate a random JWT_SECRET locally and keep it private. Leave CLIENT_URL set to
          http://localhost:5173 for development.
        </p>
        <pre>openssl rand -hex 48</pre>
        <h2>3. Start and verify</h2>
        <p>
          For local MongoDB, run <code>npm run db:dev</code> with MongoDB Community Server
          installed. It uses port 27941. Start the API and web app in a second terminal.
        </p>
        <pre>npm run dev</pre>
        <p>
          Open the local site at http://localhost:5173. The check below requests /api/ready through
          the web server and waits for a MongoDB ping.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border p-4 text-sm">
          <span role="status">
            {status.isFetching
              ? 'Checking database…'
              : status.isSuccess
                ? 'API and MongoDB connected'
                : status.error?.message === 'Replica set required'
                  ? 'Replica set required'
                  : status.error?.message === 'Database unavailable'
                    ? 'Database unavailable'
                    : 'Could not reach the readiness endpoint'}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={status.isFetching}
            onClick={() => void status.refetch()}
          >
            <RefreshCw />
            Check again
          </Button>
        </div>
      </article>
    </main>
  )
}
