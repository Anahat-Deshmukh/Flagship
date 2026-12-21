# Flagship

Feature flag and release management for engineering teams. Deploying an application can expose unfinished work to everyone. Flagship aims to let a server decide at request time whether to use a new path, then let its owner change that decision without another deploy.

**Development status** — Foundation complete. Phase 2 is paused for [Code0 activity 1](docs/CODE0.md). The [checklist](CHECKLIST.md) tracks the remaining work.

[![Flagship local configuration preview](docs/images/preview.png)](docs/images/preview.png)

## What runs now

- Dark, responsive React landing page, keyboard-operable configuration preview and developer setup guide. The preview has isolated tab-local examples, including a toggle and percentage slider. Reloading discards edits.
- Express health and MongoDB readiness endpoints, validated server configuration, request limits, CORS, Helmet and a reusable Mongoose connection.
- Separate web, backend and server SDK workspaces with a lockfile, static checks, test runner configuration and GitHub Actions.

Registration, session, profile, project and environment services and routes compile against a [storage contract](backend/src/contracts/management.ts). They are not mounted in the running app until the candidate's models and MongoDB adapter are ready.

Persistence, the management console, real evaluations, targeting, scoped keys, audit history, analytics, live storefront, seed and SDK client remain in development. No deployment or public repository exists for this workspace.

## Run from a clone

Use Node 24, npm 11 and either a dedicated local MongoDB or an isolated Atlas database. From the root with nvm installed, run the following on first setup.

```sh
nvm use
npm ci
cp -n backend/.env.example backend/.env
openssl rand -hex 48
```

Put the generated secret in backend/.env. Never share it or commit it. The frontend requires no secrets.

| Variable    | Value                                                                               |
| ----------- | ----------------------------------------------------------------------------------- |
| MONGODB_URI | Private MongoDB URI including a dedicated database name such as flagship_dev        |
| JWT_SECRET  | Private random value, at least 32 characters                                        |
| CLIENT_URL  | Exact browser origin without a trailing slash, normally http://localhost:5173       |
| PORT        | 5050 by default to avoid macOS AirPlay on 5000                                      |
| NODE_ENV    | development locally, production on Vercel, test only with separate TEST_MONGODB_URI |

Run `npm run dev` for both workspaces. Open the [local preview](http://localhost:5173/#demo) or [setup and connectivity guide](http://localhost:5173/docs). For just the preview, `npm run dev -w frontend` works without a database. The guide can only report readiness with the API and MongoDB running.

There is no seed command yet. The planned idempotent seed will operate only on a dedicated development database. Never point it at unrelated data.

## Architecture and stack

```mermaid
flowchart LR
    Browser[React and Vite] -->|/api| HTTP[Express on Node]
    HTTP -->|readiness| DB[(MongoDB via Mongoose)]
    HTTP -. planned .-> Services[Management and evaluation]
    Services -.-> DB
    SDK[Server SDK] -. planned .-> HTTP
```

- **frontend/** — TypeScript, React Router, TanStack Query, Tailwind, shadcn/ui components, Inter and Lucide. React Hook Form, Zod and Recharts are installed for the console.
- **backend/** — Express 5, TypeScript, Mongoose, Zod, bcrypt, JWT, Helmet, CORS and express-rate-limit. See [architecture and data requirements](docs/ARCHITECTURE.md).
- **packages/sdk/** — Server-side TypeScript contracts. **api/** exports Express for the Vercel Function.
- **docs/** — [Plan](docs/PLAN.md), [API reference](docs/API.md), [OpenAPI](docs/openapi.json), [deployment](docs/DEPLOYMENT.md) and [decisions](docs/ENGINEERING_DECISIONS.md).
- **.github/workflows/** — CI. Contributor rules live in [AGENTS.md](AGENTS.md).

## Intended integration

The following shows the planned Node SDK interface. It is not executable in this checkpoint. Keep environment keys on the application server.

```ts
import { createClient } from '@flagship/sdk'

const flags = createClient({
  apiKey: process.env.FLAGSHIP_API_KEY!,
  baseUrl: process.env.FLAGSHIP_API_URL!,
})
const useNewCheckout = await flags.isEnabled(
  'new-checkout',
  { userId: 'user-123', attributes: { plan: 'premium' } },
  false,
)
```

## Verification and delivery

See [TESTING.md](TESTING.md) for the commands, results and isolation requirements. Local type checking, lint and builds passed. Vitest and Playwright found no tests. The desktop screenshot above is a genuine capture of the local preview. The example values are independent of user evaluations.

One Vercel project keeps browser calls same-origin. The deployment plan uses a shared Express function and Atlas. Serverless rate limiting is per instance. See the [deployment guide](docs/DEPLOYMENT.md) for setup, unverified assumptions and remote checks. No deployment has been attempted.

## Code0 experience

All five candidate-led activities are pending. Start with the [schema and indexing handoff](docs/CODE0.md). Use [the experience log](CODE0_EXPERIENCE.md) to record the actual prompts, changes and results. This summary will be updated after each genuine handoff.

## Further work

Complete the boolean flag release path and verify the entire demo before considering typed values, collaboration, complex targeting or deeper analytics. No production security certification is implied.
