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

## Code0 1 and Phase 2 verification on 21 December 2026

These checks supersede the pre-integration status above. The submitted draft in `284187d` passed `npm run typecheck -w backend` and `npm run lint`. The initial `npm run format:check` flagged docs/DATABASE.md. It was corrected during integration in `84f00c0`.

### Independent integration checks

Node 24.6.0 and MongoDB 8.2.1 were used. A fresh loopback replica set and a unique flagship_test_ database were created for these checks. One-off Supertest requests used synthetic accounts and in-process app instances. Direct database inspection checked indexes, storage and transaction effects. No Atlas or developer data was used. These are observations from this run, separate from the future automated suites.

| Area                      | Observations                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startup and indexes       | Readiness returned 200. Inspected the six collections and their indexes. The query plan used the project/archive/date/ID index for newest flags.                                                                                                                                                                                                                |
| Accounts                  | Two concurrent registrations for one email returned 201 and 409. Case-variant duplicate returned 409. Ordinary user queries and account responses omitted the password hash. Login and account read returned 200. Logout returned 204 and the subsequent protected read returned 401.                                                                           |
| Browser request checks    | Untrusted origin and missing custom request header returned 403. Unauthenticated project access returned 401. Invalid IDs and an object in a boolean field returned 400.                                                                                                                                                                                        |
| Projects                  | Three distinct environment IDs at creation. Concurrent edits produced 200 and 409. A foreign owner could neither read nor edit the project. Archived projects disappeared from the list and blocked project edits, flag and key reads, and flag creation.                                                                                                       |
| Environments              | Duplicate production key returned 409. Two additions at the same version produced 201 and 409 with one new environment. A custom environment added a disabled version 1 configuration to an existing flag. A foreign environment ID returned 404.                                                                                                               |
| Definitions               | Two creates using one key yielded 201 and 409. Another project accepted that key. Archive hid the flag from active lookup and prevented editing. The key stayed reserved until restoration. Metadata editing, literal substring search, enabled and tag filters, archive filters and restoration worked.                                                        |
| Configurations            | A 32.25% development edit left staging and production disabled at version 1. Concurrent edits at the same version produced 200 and 409. Concurrent edits in different environments both returned 200. An out-of-range percentage and a third decimal place returned 400. Production edits and archival of a production-enabled flag required confirmation.      |
| History and audit         | Restoring version 2 from version 3 yielded version 4 with prior snapshots 3, 2, 1. Pagination and environment filtering worked. Deliberately inserting a conflicting snapshot on an isolated fixture caused a generic 500 on update. The transaction kept the original live version, switch and audit count.                                                    |
| Key lifecycle             | Creation and rotation each returned 201 with different secrets. Rotating the retired key returned 404. Revocation returned 204. No raw secret appeared in stored key records, listings or audit output. The digest was absent from listings, default model projection and audit output. Key authentication and its dedicated security review are still pending. |
| Local startup and browser | The development helper reached PRIMARY in its separate new directory. The guide used the disposable test backend. Keyboard activation of Check again returned 200 at 1250 and 375 pixels with no horizontal overflow.                                                                                                                                           |
| Documentation             | The OpenAPI document describes 27 operations. All 62 internal references resolved.                                                                                                                                                                                                                                                                              |

### Command results after integration

- `npm ci` succeeded from the root. npm reported zero known vulnerabilities during installation.
- `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm run build` passed.
- `npm test` and `npm run test:e2e` each exited 1 because no tests were found. Authoring the automated suites remains reserved for Code0 activity 5. No coverage percentage is claimed.

The eventual browser and integration fixtures need a disposable replica set. The test URI guard requires a unique local flagship_test_ database with no query string. Do not reuse the development helper's database.

## Code0 2 rollout review on 21 December 2026

The incoming implementation and recorded session are preserved in `1bdd42e`. The integration is in `2318598`. These were independent, one-off checks on Node 24.6.0. They supplement the [original Code0 session record](CODE0_EXPERIENCE.md#2-deterministic-feature-rollout-engine-implementation). No candidate verification or formal automated coverage is implied.

### Assignment and numeric boundaries

- Compared the six recorded cases and 10,000 additional delimiter, Unicode, control-character and whitespace inputs with Python's hashlib, compact UTF-8 JSON serialization and unsigned big-endian integer conversion. One source run and two fresh compiled runs matched all 10,006 values. The six recorded buckets were 9894, 359, 4510, 9599, 1285 and 5476.
- Checked all 10,000 buckets against all 10,001 integer hundredth thresholds before and after integration. There were zero discrepancies in 100,010,000 decisions per run. Both API validators accepted all valid thresholds after integration. The submitted 15 invalid cases yielded five TypeErrors and ten RangeErrors.
- Repeated the distribution run for flag checkout, environments env-1 and env-2, and decimal string user IDs 0 through 99999. All repeated buckets matched. Zero users lost eligibility as the percentage increased. Four users shared their bucket across the two environments. Bucket equality is possible across different inputs.
- The ten consecutive 1,000-bucket groups held 9,939, 9,946, 10,129, 9,917, 10,026, 9,954, 10,021, 9,980, 9,990 and 10,098 users. At 0%, 0.01%, 0.29%, 12.5%, 32.25%, 50%, 99.99% and 100%, the simulated eligible counts were 0, 11, 278, 12,470, 32,221, 49,957, 99,994 and 100,000. These are synthetic diagnostics only.

### Integration findings

| Check              | Observed outcome                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Precision mismatch | The prior HTTP validator accepted 0.30000000000000004, 1e-25 and Number.MIN_VALUE while the engine rejected them. The shared predicate now rejects those values. Ten invalid percentage cases were rejected by both input validators and the engine.                                                                                                             |
| Fallback           | A preview override initially masked malformed saved precision. After correction, 15 combinations of missing, malformed or duplicate settings and overrides all returned FALLBACK with the expected caller default and null bucket and version.                                                                                                                   |
| Legacy repair      | Initially, correcting excessive precision failed with 500 while saving history. The fix allowed an explicit edit to 0.3, preserved 0.30000000000000004 in history and rejected its reactivation with 409. Restoring a valid snapshot still advanced the version.                                                                                                 |
| Preview            | A synthetic user's development bucket stayed fixed across saved and temporary 0% and 100% decisions. Production and staging remained independent. Disabled and explicit-list precedence, inverted on/off values and label changes behaved as expected. Flag data including timestamps, history count and audit count did not change during preview.              |
| Access             | Supertest checks returned 401 without a session, 403 for an untrusted origin and 404 for another owner, a foreign environment or archived resources. Invalid IDs in the body and unauthorized override fields returned 400.                                                                                                                                      |
| Storage regression | Inspected indexes on six collections in a fresh disposable loopback replica set. Rechecked duplicate flag creation (201 and 409), reuse in another project, environment addition and duplicate prevention, stale edits, archive and restore, key redaction, logout, login and versioned rollback. The test database was stopped and its temporary files removed. |
| API documentation  | The updated OpenAPI file has 28 operations and 64 internal references. All references resolved.                                                                                                                                                                                                                                                                  |

### Repository commands

The clean root install with `npm ci`, `npm run typecheck -w backend`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run build` passed. Both `npm test` and `npm run test:e2e` exited 1 because no test files were found. The formal suites remain reserved for Code0 activity 5. No browser UI was changed in this review.

## Before Activity 3 integration

On 21 December 2026 the checkout at `711ed0f` contained the targeting interface only. Code0 had submitted a plan for approval. No parser or matcher was available for independent review. These one-off checks used the compiled evaluator and request validators with synthetic data on Node 24.6.0.

- Five decisions with inverted on and off values confirmed disabled, blocklist and allowlist precedence, case-sensitive user IDs and the 0% and 100% rollout boundaries.
- All 18 fallback checks returned the expected default and null version and bucket. The six inputs were missing settings, a nonempty rule list, null rules, excess rollout precision, a blank allowlist ID and a numeric blocklist ID. Each was tried with a 100% override and a caller default of true, false or omitted.
- The existing validators accepted a user-only preview and an enabled-state edit. They rejected preview attributes and a rules edit. The nonempty-rule fallback above records the behavior to revisit when targeting is integrated.
- The clean root install, backend and workspace type checks, lint, formatting, workspace build and `git diff --check` passed. Vitest and Playwright each exited 1 because they found no test files.

## Storage and test discovery review

On 21 December 2026, Codex rechecked the Activity 1 integration and inspected the reported Activity 5 handoff. The following results come from independent, one-off checks on Node 24.6.0. They do not count toward the automated suites.

### Configuration integrity

Supertest ran against a new loopback MongoDB 8.2.1 replica set with synthetic accounts and a dedicated test database. Direct fixture writes introduced malformed data for these checks. The temporary server was stopped and its files removed.

| Case                  | Observed result                                                                                                                                                                                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicate settings    | Before `4c63fa4`, history and an edit each returned 200 for two configurations in one environment. The edit advanced only one copy. After the fix both returned 409.                                                                                                                                 |
| Type conversion       | A stored string `"true"` became an enabled switch during an unrelated percentage edit. Rollback also accepted a string switch. Both operations now return 409 before writing.                                                                                                                        |
| Invalid live data     | Across 12 malformed or duplicate configurations, all 24 previews used the requested fallback. All 36 history, edit and rollback requests returned 409. The flag, project release revision, history count and audit count stayed unchanged.                                                           |
| History               | Five malformed snapshot variants were rejected without changes. A valid rollback produced version 3. Explicit precision repair preserved the original value in history and attempts to reactivate it returned 409.                                                                                   |
| Field projection      | An extra storage field initially appeared in responses and audit data. After the fix, the synthetic marker was absent from list, detail, history, rollback and new audit output.                                                                                                                     |
| Management regression | Matched all 10 declared indexes and their uniqueness settings across six collections. Verified normalized registration and flag key races, login, ownership, concurrent environment edits, production confirmation, archived flag backfill, restoration, key redaction and project archive behavior. |

### Test discovery and repository commands

The checkout contained none of the test files proposed in the Activity 5 plan. An in-memory TypeScript file discovery check supplied five example paths covering backend, frontend, SDK and browser tests. The original configuration included zero. After `e001449`, all five were included by the frontend or tools type check. No test files were written by this check.

The clean root install, `npm run typecheck -w backend`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` and `git diff --check` passed. `npm test` and `npm run test:e2e` each exited 1 because no tests were found. No automated coverage or browser workflow is claimed.
