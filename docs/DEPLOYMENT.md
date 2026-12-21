# Vercel and Atlas deployment plan

**Status** — Configuration prepared for one project. No remote project, deployment or Atlas access has been verified. Complete the remaining checkpoints and obtain authorization before publishing or deploying.

One root project serves both web assets and the API. This keeps session cookies first-party with a single exact browser origin. Vercel documents [Express default exports](https://vercel.com/docs/frameworks/backend/express), [shared Node function entry points](https://vercel.com/docs/functions/runtimes/node-js), [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [function configuration](https://vercel.com/docs/project-configuration/vercel-json) and [Vite SPA rewrites](https://vercel.com/docs/frameworks/frontend/vite). The API rewrite precedes the SPA fallback. The function imports the app and never starts a server.

## Preparation after approval

1. From a fresh authorized GitHub clone, select Node 24 and run `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run test:e2e` and `npm run build`. Resolve missing suites and failures before release.
2. In Atlas, provision a dedicated database and an application user with access limited to it. Configure network access for the deployment's actual outbound connectivity. Keep separate credentials and storage for any preview environment. Never use the test database, test runner or development seed on this cluster.
3. In Vercel, import the GitHub repository from the root. Choose the Other preset, Node 24.x, `npm ci`, `npm run build` and output directory `frontend/dist`. Keep the root api/index.ts function enabled. The 15-second limit and route rules are in vercel.json.
4. Configure server-only `MONGODB_URI` including the database name, a fresh random `JWT_SECRET`, `NODE_ENV=production` and `CLIENT_URL` equal to the actual HTTPS origin with no trailing slash. Use the intended assigned or custom domain. Correct CLIENT_URL and redeploy if the origin changes. Do not prefix secrets with VITE_. No PORT is needed in the function.
5. Only once authorized, deploy and verify the checks below. No live URL is assumed.

## Remote verification

- Verify a hard refresh of /docs returns the SPA, assets load, /api/health returns JSON and /api/ready succeeds. Unknown API paths must return JSON 404 instead of the SPA.
- Check the observed request IP and trusted proxy chain before configuring Express proxy trust. In-memory throttling is instance-local. This build has no distributed rate limiter.
- Verify secure cookies, expiry, CORS, rejection of cross-origin writes, owner isolation, key revocation and the seeded demo workflow in a separately authorized non-production environment.
- Review function logs for secrets, inspect response cache headers and monitor connection usage across instances. Keep a known-good deployment for rollback. Code rollback does not roll back data.
