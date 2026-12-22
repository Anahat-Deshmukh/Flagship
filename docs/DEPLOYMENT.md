# Vercel and Atlas deployment

**Status** — Configured as one project. The [local verification](../TESTING.md) exercised a Node 24 bundle from the Vercel builder. No remote workflow, hosted routing or Atlas access has been verified. Obtain explicit authorization before publishing or deploying.

One root project serves both web assets and the API. This keeps session cookies first-party with a single exact browser origin. Vercel documents [Express default exports](https://vercel.com/docs/frameworks/backend/express), [shared Node function entry points](https://vercel.com/docs/functions/runtimes/node-js), [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [function configuration](https://vercel.com/docs/project-configuration/vercel-json) and [Vite SPA rewrites](https://vercel.com/docs/frameworks/frontend/vite). The API rewrite precedes the SPA fallback. The function imports the app and never starts a server.

## GitHub preparation

The repository contains one npm lockfile and a [read-only Actions workflow](../.github/workflows/ci.yml) for Node 24 on Ubuntu. The workflow installs MongoDB Community Server and Playwright Chromium and runs the build through the browser suite's pretest script. No hosted database credentials are needed. Review the commit history, screenshot contents, ignored files and staged diff again before publication. Keep local databases, .env files, keys, traces and build outputs private.

Only after approval, create an empty GitHub repository under the intended account, choose the approved visibility, add its SSH URL as origin and push main. Verify Actions before connecting Vercel. Importing a Git repository can trigger a deployment, so obtain deployment approval first.

## Preparation after approval

1. From a fresh authorized GitHub clone, select Node 24, install mongod and run `npm ci`, `npx playwright install chromium --only-shell`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run test:e2e` and `npm run build`. Resolve missing suites and failures before release.
2. Follow [Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/). Provision a dedicated transaction-capable deployment and database user with readWrite on flagship_production only. Put the database name in the SRV URI path before any query string and percent-encode credential components. Permit only the required egress addresses or private network. Confirm network access with the platform owner instead of opening the cluster globally. Keep separate credentials and storage for any preview environment. Never use the test database, test runner or development seed on this cluster.
3. In Vercel, import the GitHub repository from the root. Choose the Other preset, Node 24.x, `npm ci`, `npm run build` and output directory `frontend/dist`. Keep the root api/index.ts function enabled. The 15-second limit and route rules are in vercel.json.
4. Configure server-only `MONGODB_URI` including the database name, a fresh random `JWT_SECRET`, `NODE_ENV=production` and `CLIENT_URL` equal to the actual HTTPS origin with no trailing slash. Use the intended assigned or custom domain. Correct CLIENT_URL and redeploy if the origin changes. Do not prefix secrets with VITE_. No PORT is needed in the function.
5. Only once authorized, deploy and verify the checks below. No live URL is assumed. The store makes a 6.5-second server-side SDK request to CLIENT_URL. This requires a reachable canonical domain that serves the same deployment and database without redirects or an interactive preview login. Use one stable origin per environment. Avoid sending store keys to external domains or weakening deployment protection.

## Remote verification

- Verify a hard refresh of /docs returns the SPA, assets load, /api/health returns JSON and /api/ready succeeds. Unknown API paths must return JSON 404 instead of the SPA.
- Confirm the [Vercel request headers](https://vercel.com/docs/headers/request-headers) produce the intended per-client identities. General and evaluation throttling is instance-local. Login and registration counters and session revocations live in MongoDB.
- Verify secure cookies, expiry, CORS, rejection of cross-origin writes, owner isolation, key revocation and the in-app Orbit Store workflow in a separately authorized non-production environment.
- Reopen the deployment after a cold start and verify the saved flags and history are still present. Rotate a test key and check both endpoints reject the old value. Signing-secret rotation signs everyone out and requires reconnecting demo stores.
- Review function logs for secrets, inspect response cache headers and monitor connection usage across instances. Keep a known-good deployment for rollback. Code rollback does not roll back data.
