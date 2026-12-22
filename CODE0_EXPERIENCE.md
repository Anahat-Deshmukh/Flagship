# Frigga Cloud Code0 experience

The candidate reported completion of all five activities and authorized continued development without additional stops. Git preserves implementation handoffs for 1 and 2. For 3–5 the available evidence at `adc8e21` included saved Code0 plans and the candidate's reports. There were no corresponding implementation diffs or candidate test outputs in that handoff. The original review notes below capture their status at the time. The tables distinguish subsequent independent work by Codex. Unknown prompt text, candidate edits and extension-run results remain pending evidence.

## 1. MongoDB schema design and indexing review

**Status** — Accepted after independent integration and verification. The following prompt, file descriptions and observations describe the original draft in `284187d`.

**Problem** — A project shares flag keys across environments. A release in one environment must leave the others unchanged. The storage design also needs to prevent duplicate keys under concurrent writes and restrict project access to its owner.

### Actual Code0 prompt

```text
You are working on Flagship, a MERN-based feature flag and release management platform.

Read AGENTS.md, docs/CODE0.md, backend/src/contracts/management.ts and the existing database configuration files.

Complete Code0 Activity 1: MongoDB schema design and indexing.

Implement the required Mongoose models according to the checkpoint specification.

Ensure:
- Appropriate field types, validation and default values.
- Correct document relationships and references.
- Unique compound indexes.
- Project and environment isolation.
- Timestamp management.
- Efficient query patterns.
- Prevention of duplicate feature flag keys.
- TypeScript compatibility.

Explain your schema design, indexing decisions, potential consistency issues and how I can independently verify the implementation.

Implement changes directly if supported; otherwise, provide the exact code and file locations.

Do not modify unrelated components or access database credentials.
```

### Code0 assistance and files created

Code0 reviewed the checkpoint and management contract, drafted Mongoose models and documented the proposed indexes. The working tree shows five new, untracked files.

- [user.ts](backend/src/models/user.ts) trims and lowercases email addresses and declares a unique email index.
- [project.ts](backend/src/models/project.ts) embeds environments, indexes projects by owner and archive state, and checks the owner and expected version before incrementing the version in the same update.
- [flag.ts](backend/src/models/flag.ts) declares a unique `(project, key)` index and stores boolean values and a rollout percentage from 0 to 100 alongside one environment reference.
- [audit.ts](backend/src/models/audit.ts) records the actor, action, project, optional environment, before and after values, and time.
- [DATABASE.md](docs/DATABASE.md) describes the proposed relationships, index rationale and verification checklist.

### Issues and evidence

During the session, Code0 reported problems with the audit value arrays and the Mongoose timestamp option. The saved schema uses `type: Array` and an object for `timestamps`. Code0 later reported that type checking passed. The transcript contains no compiler output identifying the command or confirming its result.

The saved files leave two questions for review. The unique flag index covers archived records too, despite the design notes saying archived keys can be reused. Also, embedded environments disable `_id`, while each flag references one environment by ID. How a single project key supports independent settings for several environments remains unresolved.

### Suggested independent verification at handoff

1. With Node 24, run `npm run typecheck -w backend`, `npm run lint` and `npm run format:check` from the repository root. Record each result separately.
2. Compare the draft with [checkpoint 1](docs/CODE0.md) and the [management contract](backend/src/contracts/management.ts). Check environment IDs, per-environment settings, immutable versions, API key digests and archive handling.
3. After integration, inspect the indexes in a disposable local Flagship database. Race two inserts for the same project and key, try the key in another project, and check reuse after archival.
4. Verify that a foreign owner, an archived project and a stale version each block edits. Change one environment and confirm the others retain their settings.

### Independent changes and outcome

The candidate reported completion. The original Code0 draft and notes are in `284187d`. The candidate's own terminal output and any separate personal edits remain unreported. The following changes and results belong to the subsequent Codex review in `84f00c0`.

- The received draft passed backend type checking and lint under Node 24. Prettier reported a mismatch in docs/DATABASE.md. The initial static checks did not establish that the models worked with the application connection or met the storage contract.
- The integration kept embedded environments, the normalized email index, project-key uniqueness and version checks. It added stable environment IDs and independent flag configurations, retained archived keys for restoration, bound all models to the cached connection, excluded archived projects and introduced history and digest-only API key storage. The database notes now distinguish application checks from database constraints.
- Independent checks on a disposable local MongoDB replica set exercised concurrent duplicates, cross-owner access, stale versions, archive/restore and environment isolation. A forced history insert failure left the live configuration and audit count unchanged. Rollback created a new version. See [TESTING.md](TESTING.md) for the observed results.
- Format checks, lint, type checking and builds passed after integration. Vitest and Playwright each exited 1 because no test files exist. No automated suite is credited to this activity.

**Outcome** — The integrated storage contract and management API passed the recorded checks. The initial schema gaps are resolved. The next candidate activity is the rollout implementation.

**Subsequent independent review** — In `4c63fa4`, Codex addressed duplicate environment configurations, implicit type conversion during edits and rollback, and unexpected fields in configuration responses and new audit events. The [follow-up checks](TESTING.md#storage-and-test-discovery-review) used synthetic records. The original Code0 submission remains in `284187d`.

## 2. Deterministic feature rollout engine implementation

**Status** — Code0 implemented the two [rollout functions](backend/src/engine/rollout.ts) and ran the checks below. Independent integration was accepted. Separate personal verification by the candidate remains unreported.

**Problem** — Returning users should keep their assignments as other users arrive. Raising the percentage should add eligible users without removing anyone already included.

### Actual Code0 prompt

```text
Analyse the existing Flagship codebase, AGENTS.md, docs/CODE0.md and relevant evaluation engine contracts.

Complete Code0 Activity 2: Deterministic feature rollout engine.

Implement a reusable, independently testable percentage-based rollout engine using Node.js Crypto.

Ensure:
- Deterministic hashing using flag key, environment identifier and user identifier.
- Stable user buckets between 0 and 9,999.
- Consistent user assignments across repeated evaluations.
- Correct behaviour at 0% and 100% rollouts.
- Gradual rollout behaviour without unnecessarily reassigning existing users.
- Environment isolation.
- Input validation and safe fallback behaviour.
- TypeScript compatibility.

Keep the evaluation engine independent of Express route handlers and database models.

Explain the hashing algorithm, mathematical logic, edge cases and independent verification steps.

Follow existing architecture and checkpoint contracts. Do not modify unrelated components.
```

### Implementation and edge cases

Code0 used the [Rollout contract](backend/src/engine/contracts.ts) and the [evaluation order](docs/API.md). The module imports only Node Crypto at runtime. It needs no server, database, clock or stored assignments.

- `bucketFor` hashes the UTF-8 JSON array `[flagKey, environmentId, userId]` with SHA-256. The array preserves field boundaries even when IDs contain delimiters. The stable environment ID separates assignments across environments. The editable label and percentage never enter the hash.
- The first eight digest bytes form an unsigned big-endian integer. Taking the remainder modulo 10,000 before converting from BigInt to Number gives a bucket from 0 to 9,999. Different inputs can share a bucket. Changing the encoding or hash could reassign existing users.
- `inRollout` rounds `percentage × 100` to an integer and checks that dividing it by 100 recovers the input. This handles floating-point noise at 0.29% and rejects excess precision. A bucket qualifies only below that threshold. At 12.50%, buckets 0 through 1,249 qualify. At 0% none qualify and at 100% all do. Raising the threshold only adds buckets.
- Non-string or blank identifiers throw `TypeError`. Invalid buckets and percentages throw `RangeError`. Security Reviewer found no issues in its static input review. The future evaluator must catch these errors and use the request fallback, defaulting to false. An ordinary `false` result from `inRollout` selects the configured off value.

### Observed Code0 results

Node 24.6.0 produced these buckets twice per input in each of two fresh processes. The last two delimiter cases would be identical if the fields were joined with a colon.

```text
["checkout","env-1","user-7"]   9894
["checkout","env-2","user-7"]    359
["banner","env-1","user-7"]     4510
["checkout","env-1","雪|☀"]     9599
["a:b","c","d"]                 1285
["a","b:c","d"]                 5476
```

- All 10,001 thresholds passed the boundary checks. The 15 invalid inputs produced five type errors and ten range errors.
- Across 100,000 synthetic users, every repeated bucket matched and remained in range. No eligible user dropped out as the percentage rose through 0, 0.01, 0.29, 12.5, 32.25, 50, 99.99 and 100. Four users shared the same bucket across the two environments.
- Counts for consecutive groups of 1,000 buckets were 9,939, 9,946, 10,129, 9,917, 10,026, 9,954, 10,021, 9,980, 9,990 and 10,098. Each group would average 10,000 users under uniform assignment.
- The clean install, backend and workspace type checks, lint, formatting and workspace build passed. Vitest and Playwright each exited 1 because they found no tests. Formal test creation remains reserved for Activity 5.

### Independent verification

Run the commands below from the repository root with Node 24. Run the first vector command in two fresh processes and compare the printed values with the six samples above. Check the boundary count, validation errors and distribution separately. The commands use synthetic IDs and require no credentials.

<details>
<summary>Session commands, with the local home directory written as <code>$HOME</code></summary>

```sh
$HOME/.nvm/versions/node/v24.6.0/bin/node --version
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm ci
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run typecheck -w backend
$HOME/.nvm/versions/node/v24.6.0/bin/node --input-type=module -e 'import {bucketFor as b,inRollout as r} from "./backend/src/engine/rollout.ts"; for(const x of [["checkout","env-1","user-7"],["checkout","env-2","user-7"],["banner","env-1","user-7"],["a:b","c","d"],["a","b:c","d"],["checkout","env-1","雪|☀"]]) console.log(JSON.stringify(x),b(...x),b(...x))'
$HOME/.nvm/versions/node/v24.6.0/bin/node --input-type=module -e 'import {bucketFor as b,inRollout as r} from "./backend/src/engine/rollout.ts"; for(const x of [["checkout","env-1","user-7"],["checkout","env-2","user-7"],["banner","env-1","user-7"],["a:b","c","d"],["a","b:c","d"],["checkout","env-1","雪|☀"]]) console.log(JSON.stringify(x),b(...x),b(...x))'
$HOME/.nvm/versions/node/v24.6.0/bin/node --input-type=module -e 'import {bucketFor as b,inRollout as r} from "./backend/src/engine/rollout.ts"; for(let k=0;k<=10000;k++){const p=k/100; if((k>0&&!r(k-1,p))||(k<10000&&r(k,p))) throw Error(String(p))} console.log("All 10001 thresholds checked")'
$HOME/.nvm/versions/node/v24.6.0/bin/node --input-type=module -e 'import {bucketFor as b,inRollout as r} from "./backend/src/engine/rollout.ts"; for(const args of [["","env","u"],["f","  ","u"],["f","env",null],["f","env",""],[0,"env","u"],[-1,10],[10000,50],[1.1,10],[NaN,50],[0,-1],[0,101],[0,0.001],[0,Infinity],[0,NaN],[0,"10"]]){let error;try{(args.length===3?b:r)(...args)}catch(e){error=e} if(!(error instanceof TypeError || error instanceof RangeError))throw Error("Expected validation failure");console.log(error.name,error.message)}'
$HOME/.nvm/versions/node/v24.6.0/bin/node --input-type=module -e 'import {bucketFor as b,inRollout as r} from "./backend/src/engine/rollout.ts"; let same=0;const counts=Array(10).fill(0);for(let i=0;i<100000;i++){const id=String(i),k=b("checkout","env-1",id);if(!Number.isInteger(k)||k<0||k>9999||b("checkout","env-1",id)!==k)throw Error(id);if(k===b("checkout","env-2",id))same++;counts[Math.floor(k/1000)]++;let wasIn=false;for(const p of [0,0.01,0.29,12.5,32.25,50,99.99,100]){const eligible=r(k,p);if((wasIn&&!eligible)||eligible!==(k<Math.round(p*100)))throw Error(id);wasIn=eligible}}console.log({counts,same})'
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run typecheck
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run lint
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run format:check
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run build
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm test
env PATH="$HOME/.nvm/versions/node/v24.6.0/bin:$PATH" npm run test:e2e
git diff --check
git status --short --untracked-files=all
```

</details>

### Independent integration and outcome

The original rollout implementation, prompt and session evidence are preserved in `1bdd42e`. The candidate's own edits and separate verification results remain unreported. These observations describe the subsequent Codex review and integration in `2318598`.

- All six supplied vectors and 10,000 additional inputs matched an independent Python calculation. The submitted TypeScript and compiled JavaScript agreed across fresh processes. All 100,010,000 combinations of valid buckets and percentage thresholds passed. The repeated 100,000-user sample reproduced the reported distribution.
- The original bucketing logic was retained. The management validator accepted some percentages that the engine rejected. A shared precision check now protects live settings and preview inputs. Historical records retain the exact old percentage when corrected. Invalid targets cannot be restored.
- A signed-in project owner can preview a user's decision without saving an override. The evaluator honors disabled settings, blocklists and allowlists, then selects the on or off value by percentage. It returns the caller's fallback for invalid or missing settings. Attribute rules remain reserved for Activity 3.
- The independent checks and command outcomes are in [TESTING.md](TESTING.md). Formatting, lint, type checks and builds passed. Vitest and Playwright each exited 1 because no suites exist yet.

**Outcome** — The deterministic rollout module is integrated. No personal verification or additional extension interactions have been inferred.

## 3. Targeting rule validation and edge-case debugging

**Status at the first review of `711ed0f`** — Implementation pending. Code0 had submitted a plan for approval. It identified two cases to verify. A missing attribute must never satisfy `notEquals`, and a first match returning `false` must stop the search. The working tree was clean and contained no `backend/src/engine/targeting.ts`. The [independent baseline checks](TESTING.md#before-activity-3-integration) cover the existing evaluator only.

### Independent follow-up

| Field                               | Record                                                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development activity                | Targeting rule validation and edge-case debugging. Candidate reported complete.                                                                                                  |
| Problem statement                   | Protect the evaluation order when attributes are absent, unsafe or mistyped and when matching rules overlap.                                                                     |
| Actual Code0 prompt used            | Pending evidence.                                                                                                                                                                |
| Code0 assistance received           | The saved targeting plan identified missing attributes with notEquals and preserving the first false match. Further session details and candidate edits are pending evidence.    |
| Changes made independently by Codex | Implemented the [parser and matcher](backend/src/engine/targeting.ts), connected validation, persistence, preview, rollback and the [editor](frontend/src/pages/RuleEditor.tsx). |
| Verification performed by Codex     | Exercised all six operators, strict types, invalid names, false-first matching, stored rules, a 10,000-user preview and history.                                                 |
| Actual test result                  | Engine and API cases passed in the 41-test run. Browser checks also verified the demo shopper rules. Candidate and extension results remain unverified.                          |
| Final outcome                       | Ordered targeting works in the preview and external evaluation paths.                                                                                                            |
| Relevant independent commits        | `c040be0`, `0ba12c3`                                                                                                                                                             |

## 4. API key authentication and resource isolation review

**Planning evidence only** — Code0's management security plan flagged copied sessions remaining valid after logout and per-instance authentication rate limits. The plan deferred evaluation key isolation checks until the bearer routes exist. The proposed fixes and runtime checks remain unverified. No `docs/KEY_REVIEW.md` was present at this review.

### Independent follow-up

| Field                               | Record                                                                                                                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development activity                | API key authentication and resource isolation review. Candidate reported complete.                                                                                                                                    |
| Problem statement                   | Keep sessions and environment credentials independent across owners, environments and application instances.                                                                                                          |
| Actual Code0 prompt used            | Pending evidence.                                                                                                                                                                                                     |
| Code0 assistance received           | The management security plan raised logout replay and per-instance authentication throttling. The plan deferred bearer checks. Further session details and candidate edits are pending evidence.                      |
| Changes made independently by Codex | Added [shared session revocation](backend/src/middleware/session.ts), shared login budgets and [scoped key authentication](backend/src/middleware/evaluation.ts). Wrote the [independent review](docs/KEY_REVIEW.md). |
| Verification performed by Codex     | Tested two instances, two accounts, separate environment keys, archive, rotation, revocation, strict request context and both evaluation routes.                                                                      |
| Actual test result                  | Supertest cases passed, including copied-cookie rejection after logout and a shared 429 on attempt 16. Candidate and extension results remain unverified.                                                             |
| Final outcome                       | Management and evaluation boundaries were verified locally. Hosted proxy behavior remains unverified.                                                                                                                 |
| Relevant independent commits        | `c040be0`                                                                                                                                                                                                             |

## 5. Automated test creation and debugging

**Handoff review** — The candidate reported completion. Code0's saved plan proposed `backend/tests/engine.test.ts`, `backend/tests/api.test.ts`, a disposable database helper and CI setup. It explicitly left targeting and bearer evaluation coverage open. The review found no test files or changes to CI. The [independent checks](TESTING.md#storage-and-test-discovery-review) confirmed that both runners found no tests. Activity 5 acceptance remains pending.

### Independent follow-up

| Field                               | Record                                                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development activity                | Automated test creation and debugging. Candidate reported complete.                                                                                                                                                          |
| Problem statement                   | Prove the release lifecycle on isolated data through the API, SDK and UI.                                                                                                                                                    |
| Actual Code0 prompt used            | Pending evidence.                                                                                                                                                                                                            |
| Code0 assistance received           | The saved test plan proposed engine and API tests, disposable MongoDB and CI. It left targeting and bearer coverage open. Further session details and candidate edits are pending evidence.                                  |
| Changes made independently by Codex | Authored Vitest, Supertest, Testing Library and Playwright suites, the disposable test runner and CI. Corrected the DOM testing dependency, browser choice, profile locator, store cache invalidation and light theme class. |
| Verification performed by Codex     | Ran the workspace checks, fresh installation, real SDK integration and browser workflows. See [verification record](TESTING.md).                                                                                             |
| Actual test result                  | 41 Vitest and four Chromium tests passed locally. Four Chromium tests also passed against a locally packaged Vercel function. Candidate and extension results remain unverified.                                             |
| Final outcome                       | All requested local suites have executable coverage. No remote CI result is claimed.                                                                                                                                         |
| Relevant independent commits        | `c040be0`, `0ba12c3`, `80ce4f0`, `8deb31e`, `9e13d04`                                                                                                                                                                        |
