# Flagship

**Release boolean features to a few users, inspect the decision and roll back without redeploying.** Flagship is a MERN feature management console built for the Frigga Cloud assessment. It includes a server-side TypeScript SDK and a working store that consumes the evaluation API.

[Run locally](#run-locally) · [Demo walkthrough](#try-a-release) · [HTTP API](docs/API.md) · [Test record](TESTING.md) · [Code0 experience](CODE0_EXPERIENCE.md) · [Deploy](docs/DEPLOYMENT.md)

![Orbit Store flags in the Development environment](docs/images/flags.png)

## What problem does it solve?

Shipping an experimental checkout to every customer at once makes failures expensive. A developer can deploy both paths once, release to an allowlist or a stable percentage, test an individual decision and restore an earlier configuration. Production stays isolated while the developer experiments in Development.

- **Workspace** — Register, sign in, change your display name and switch between owned projects. Each project starts with Development, Staging and Production. Add custom environments as needed.
- **Releases** — Search, filter, sort, edit, archive and restore flags. Configure boolean values, lists, ordered attribute rules and percentages per environment. Confirm production edits explicitly.
- **Inspection** — Preview a user or a cohort of up to 10,000 simulated users. Inspect bucket, version, reason and returned value. Real API counts and release history have separate views.
- **Integration** — Issue an environment key once, rotate or revoke it, and evaluate a flag or a set of flags from a server. Review changes and restore previous settings as a new version.

## Run locally

Use Node.js 24, npm 11 and Git. For the local helper and automated suites, install MongoDB Community Server 8 with `mongod` on PATH. An existing dedicated replica set or Atlas can serve the application. A standalone database cannot run release transactions.

From the root of a fresh clone, select Node 24 with your version manager and install the workspaces.

```sh
node --version
npm ci
cp -n backend/.env.example backend/.env
```

Edit the ignored `backend/.env` locally. These commands print the local URI and a new random signing secret for first setup. Keep the outputs private.

```sh
printf '%s://%s/%s\n' mongodb 127.0.0.1:27941 flagship_dev
openssl rand -hex 48
```

| Variable                  | Local value or requirement                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| MONGODB_URI               | First command's output for the local helper. Otherwise use a dedicated database such as flagship_dev in the URI path. |
| JWT_SECRET                | Second command's output. Use at least 32 characters and different secrets per deployment.                             |
| CLIENT_URL                | `http://localhost:5173`, exact origin without a trailing slash                                                        |
| NODE_ENV                  | `development`                                                                                                         |
| PORT                      | `5050` by default. Vite proxies /api to this port.                                                                    |
| SEED_EMAIL, SEED_PASSWORD | Optional local seed account. Leave empty for in-app setup.                                                            |

Run `npm run db:dev` in one terminal for a persistent local, loopback-only replica set under `backend/.flagship.local`. Leave it running. In a second terminal run `npm run dev`. This builds the SDK and starts Vite and Express. No frontend secret or API URL is needed.

Open [Flagship](http://localhost:5173), [the connection guide](http://localhost:5173/docs) or [database readiness](http://localhost:5173/api/ready). A readiness failure warrants checking the URI, replica set and network. A rejected management write warrants checking the exact browser origin.

### Try a release

1. Register and choose **Open demo project**. The server provisions a private Orbit Store project, four flags and a restricted Development key. Reopening it preserves edits.
2. In **Live demo**, compare Mia, Theo and June. Theo has the Pro benefit. Theo and June see the beta collection.
3. Select **Edit store flags**, enable **New checkout** in Development, then reopen **Live demo**. Classic checkout becomes Express checkout. Toggle **Dark promotion** to change the theme. Use **Refresh store** when editing from another tab.
4. In **Playground**, pick New checkout, try 12.5% with 1,000 users and inspect the decision. The preview leaves the saved rollout and analytics untouched.
5. Open the flag history and restore the earlier version. Review the new version and **Audit logs**. Inspect **Analytics** for actual store decisions.

For an optional **command-line seed**, set SEED_EMAIL and SEED_PASSWORD locally with a password of at least 12 characters and at most 72 UTF-8 bytes. Run `npm run seed` against the local helper before signing in. It only accepts development mode and a loopback 127.0.0.1 URI with an explicit port and database flagship_dev. It authenticates an existing account or creates one. Repeating the seed reuses the active demo. Remove seed credentials from the file after use. Never seed Atlas.

![Orbit Store after switching checkout](docs/images/store.png)

[Playground screenshot](docs/images/playground.png) · [375px phone layout](docs/images/mobile.png). These captures came from local Chromium against isolated synthetic accounts. The landing-page illustration is browser-local. The signed-in playground and store use the backend.

## Architecture and repository

```mermaid
flowchart LR
  Console[React and Vite] -->|Session cookie| Manage[Express management]
  Manage -->|Preview| Engine[Boolean evaluator]
  Manage -->|Owned writes| DB[(MongoDB)]
  Manage --> Store[Demo bridge]
  Store --> SDK[Server SDK]
  App[Your server] --> SDK
  SDK -->|Environment key| Eval[Evaluation API]
  Eval -->|Settings and counters| DB
  Eval --> Engine
```

| Path                                                 | Responsibility                                                                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [frontend](frontend)                                 | React, TypeScript, React Router, Vite, Tailwind, shadcn/ui components, TanStack Query, React Hook Form, Zod, Lucide and Recharts |
| [backend/src](backend/src)                           | Express 5, Mongoose, JWT sessions, bcrypt, request validation, services, storage and the standalone engine                       |
| [packages/sdk](packages/sdk)                         | Server-only ESM client using fetch and timeouts                                                                                  |
| [api](api), [vercel.json](vercel.json)               | Vercel function entry, static build and rewrites                                                                                 |
| [scripts](scripts), [e2e](e2e)                       | Disposable MongoDB harness and Playwright workflows                                                                              |
| [docs](docs), [.github/workflows](.github/workflows) | Contracts, deployment, design and continuous integration                                                                         |

MongoDB stores users and owned projects with embedded environments. A unique project/key identifies a flag with one configuration per environment. Version snapshots and audit events are separate records written transactionally. Other collections store key digests, daily counts and expiring session and login records. See [indexes and schema](docs/DATABASE.md), [request flow](docs/ARCHITECTURE.md) and [security review](docs/KEY_REVIEW.md).

## Evaluate from a server

Issue a key from **API keys** for the intended project and environment. Save it immediately in the consuming server's secret store as FLAGSHIP_API_KEY. Set FLAGSHIP_API_URL to the trusted origin, locally `http://127.0.0.1:5050`. Never place either credential in browser code or a VITE_ variable. Build the private workspace SDK with `npm run build -w packages/sdk` or use the root development command.

```js
import { createClient } from '@flagship/sdk'

const flags = createClient({
  apiKey: process.env.FLAGSHIP_API_KEY,
  baseUrl: process.env.FLAGSHIP_API_URL,
  timeoutMs: 3000,
})
const context = { userId: 'theo', attributes: { plan: 'pro', beta: true } }
const checkout = await flags.isEnabled('new-checkout', context, false)
const values = await flags.evaluateAll(context, { 'new-checkout': false })
```

The SDK returns resolved values or caller defaults on a timeout or request failure. Use `flags.decisions(context)` for detailed results and explicit errors. The HTTP equivalents are `POST /api/v1/evaluate` and `POST /api/v1/evaluate/all` with a bearer key. The console uses session-protected `/api/manage` routes. See [examples, errors and ordering](docs/API.md) and [OpenAPI](docs/openapi.json).

An invalid configuration uses the caller fallback. A valid configuration checks disabled, blocked, allowed, the first matching rule and finally percentage. SHA-256 assigns the exact flag key, environment ID and user ID to one of 10,000 buckets. Raising the percentage keeps previously eligible buckets. Rules can return false explicitly.

## Verification

```sh
npx playwright install chromium --only-shell
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:e2e
npm run build
```

On 21 December 2026 the local checks passed with **41 Vitest tests across four files and four Chromium workflows**. The browser suite includes desktop and phone views and exercises all seven release scenarios. The runners start separate disposable replica sets and supply test-only settings automatically. See [observed results, earlier failures and scope](TESTING.md). No hosted CI result or coverage percentage is claimed.

## Code0 and engineering choices

The candidate reported completing all five Code0 activities. The repository preserves the original MongoDB design and rollout implementations in `284187d` and `1bdd42e`. Saved plans for targeting, credential isolation and automated testing informed the remaining work. The available handoff did not contain corresponding implementation diffs for those three activities. The [activity record](CODE0_EXPERIENCE.md) distinguishes extension evidence from independent implementation and test results.

Transactions keep release, snapshot and audit writes together at the cost of requiring a replica set. The server-only SDK keeps keys out of the browser and adds a network round trip. Bounded daily totals omit user-level history. See [engineering decisions](docs/ENGINEERING_DECISIONS.md).

## Deployment and limits

Use one Vercel project rooted here with Node 24, `npm ci`, `npm run build` and `frontend/dist`. The Express function and SPA share an origin. Configure a dedicated Atlas database and server-only secrets per environment. Follow the [deployment checklist](docs/DEPLOYMENT.md) before publication. This submission has been verified locally. No public repository or live deployment is claimed.

The MVP supports owner-managed boolean flags, up to 500 active flags per bulk evaluation and 14 days of best-effort dashboard counts. API throttles outside authentication are per instance. A private preview may block the store's server-to-server call. Improvements would include shared edge limits, broader browser coverage, role-based access and additional value types.
