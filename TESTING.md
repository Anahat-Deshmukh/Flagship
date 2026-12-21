# Verification record

## Foundation checks on 21 December 2026

Local environment used Node 24.6.0, npm 11.5.1, MongoDB 8.2.1 on an isolated temporary loopback instance, and installed Chrome in headless mode.

| Command or check                                      | Observed result                                                                                                                                                                                                  |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm ci                                                | Installed from the lockfile. npm reported zero known vulnerabilities in its audit.                                                                                                                               |
| npm run format:check, npm run typecheck, npm run lint | Passed after aligning Vite across the workspaces.                                                                                                                                                                |
| npm run build                                         | Web, backend and SDK type contract compiled locally.                                                                                                                                                             |
| npm test                                              | Exit 1. Vitest found no test files.                                                                                                                                                                              |
| npm run test:e2e                                      | Exit 1. Playwright found no tests.                                                                                                                                                                               |
| HTTP smoke checks                                     | Health 200, invalid JSON 400, missing route 404, oversized body 413. Readiness returned 503 before MongoDB started and 200 on two retries without restarting the API. The Vite proxy returned 200 for readiness. |
| Browser inspection                                    | Inspected desktop and phone layouts, guide and keyboard-operated preview. The screenshot in README came from the local client.                                                                                   |

## Phase 2 checks before persistence

The combined `npm run dev` command served the guide and proxied both API probes. The unmounted management path returned 404. Manual validator checks rejected an object in the email field, a multibyte password over 72 bytes, a client-supplied owner and a repeated page parameter. A custom environment key normalized to lowercase. A test environment missing its dedicated URI was rejected. Database-backed sessions, CRUD, cross-account isolation and atomic version enforcement remain unverified.

There is no automated coverage yet. The test commands intentionally return a nonzero status with no files. CI runs static checks and builds, and skips the two suites while their directories are empty. Require the suites unconditionally when the candidate adds them. Remote Actions, Vercel and Atlas have not been tested.

## Code0 5 acceptance matrix

- **Vitest, backend/tests** — hash repeatability and range, input encoding, 0/100 and intermediate rollouts, monotonic eligibility, disabled flags, overlapping lists, all operators, false rule returns, unsafe attributes and missing configs.
- **Vitest, packages/sdk/tests** — single and bulk success, defaults, malformed responses, HTTP failures, timeouts and network errors.
- **Supertest, backend/tests** — registration, duplicate email, wrong password, logout, expiry, cookies, origin rejection, validation, project creation, default and custom environments, simultaneous edits, owner isolation, flag CRUD and restoration, API key issuance, rotation, revocation, both evaluation endpoints, rollback and redacted audit history.
- **Testing Library, frontend/tests** — accessible dialogs, project switching, keyboard controls, session expiry, API errors, empty states, production confirmations and form validation.
- **Playwright, e2e** — register and create a project, create and enable a flag, change rollout, evaluate synthetic users, issue a key, verify a live demo change, and restore an earlier version.

## Isolation and execution

Use a disposable MongoDB instance and a unique database named flagship_test_<suffix> on loopback. Copy backend/.env.test.example to backend/.env.test locally and set a test-only secret. In test mode the API reads TEST_MONGODB_URI exclusively. The candidate must wire fixture setup, teardown and test servers before browser execution. Do not use the developer database, Atlas, or external services. Do not upload traces containing tokens.

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` and `npm run build`. Install Chromium with `npx playwright install chromium` when browser cases are ready. Record actual failures and rerun counts, including skipped cases.
