# Candidate-led Code0 checkpoints

The candidate has reported completion of all five activities and requested no more checkpoint stops. These are the original assignments and acceptance criteria. See [the experience record](../CODE0_EXPERIENCE.md) for evidence and the independent follow-up. The instructions below describe the original workflow.

Use [Frigga Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) yourself in VS Code. These are task specifications, not a record of prompts. Write your own prompt, review the suggested changes and edit the working tree. Do not share .env files, credentials, customer data or private URI values. For each checkpoint, fill the relevant section in [CODE0_EXPERIENCE.md](../CODE0_EXPERIENCE.md) with what actually happened. Leave unknown items pending. Tell Codex which files changed so it can review, integrate and verify before moving on.

## 1. MongoDB schema design and indexing review — complete

**Problem.** A project has an owner, several environments and shared flag definitions. A release in one environment must leave the others untouched. Design how to store this in Mongoose and justify your indexes using real access patterns.

**Inputs and deliverables.** Open [the architecture notes](ARCHITECTURE.md) and [the management contract](../backend/src/contracts/management.ts). Use Code0 to design the TypeScript models under backend/src/models/ and record the index rationale, relationships and consistency strategy in docs/DATABASE.md. Choose the storage representation yourself. Do not connect to Atlas or run migrations. Leave the repository adapters and route wiring for the integration step.

**Contracts.** The management store must be able to return the declared public summaries, authenticate by canonical email and apply an operation in one owner's active project. Private password hashes stay in the login path. Also account for these future queries.

- Resolve an active flag by project and key, and its configuration for an environment in the same project. List/search active or archived flags with stable pagination.
- Retrieve an immutable version, compare and advance the current version, and page project or environment activity newest first.
- Identify a non-revoked environment credential by its digest, list safe key metadata and invalidate a rotated key.
- Aggregate real evaluations over a bounded time window if supporting metrics.

**Acceptance.** Cover users, projects, environments, flags, configurations, versions, API keys and audit records. Explain whether metrics are included. Show how uniqueness is enforced under concurrent writes, how archived keys are handled, and how to avoid partial project creation or partial version updates. Include timestamps, validation, a strategy for stale writes and ownership boundaries. Distinguish guarantees MongoDB can enforce from checks required in services. Justify each compound index against a query and identify redundant indexes. No plaintext credential storage or raw credentials in audit data. Run `npm run typecheck -w backend` and report its actual outcome.

**Handoff.** Leave changes in this workspace, fill entry 1 and report any unresolved trade-offs. Codex will inspect the design, implement the management store, check indexes on a disposable database, and exercise duplicate creation, owner isolation, stale edits and environment independence.

## 2. Deterministic rollout implementation — complete

**Problem.** A returning user must keep their assignment as other users arrive. Increasing the rollout must retain every previously eligible user.

**Starting point.** Read the [Rollout interface](../backend/src/engine/contracts.ts) and [evaluation order](API.md). The database-backed API already stores percentage settings to two decimal places. This activity only needs TypeScript and Node Crypto. No database, key, HTTP request or credentials are needed.

**Contract.** Implement `bucketFor(flagKey: string, environmentId: string, userId: string): number` and `inRollout(bucket: number, percentage: number): boolean` in backend/src/engine/rollout.ts. Accept a stable environment ID, not its editable label. Document input encoding, hash choice and threshold rounding. Keep this module independent of time, network, Express and Mongoose.

**Acceptance.** Use Node Crypto and unambiguous input boundaries. Results are integers in [0, 9999]. A bucket below percentage × 100 qualifies, with exact 0 and 100 boundaries. Support at most two decimal places. Reject invalid input predictably so the caller can fall back safely. Verify repeatability across restarts, delimiter-containing identifiers, monotonic growth and approximate distribution. Record actual sample vectors for later independent checks.

**Handoff.** Leave the two exported functions in backend/src/engine/rollout.ts. Run `npm run typecheck -w backend` with Node 24. In entry 2 of [the activity log](../CODE0_EXPERIENCE.md), include the prompt you actually used, assistance received, your changes, exact commands, outcomes and any unresolved edge cases. Leave formal test-suite creation for activity 5. Report completion so Codex can review and verify before the targeting checkpoint.

## 3. Targeting validation and edge cases — completion reported

**Problem.** Ambiguous matching or unsafe input can unexpectedly include users.

**Starting point.** Read the [Targeting interface](../backend/src/engine/contracts.ts), the SDK [Attributes type](../packages/sdk/src/index.ts) and the [current evaluator](../backend/src/engine/evaluate.ts). The current preview only accepts configurations with no attribute rules. Use synthetic examples. This activity needs no MongoDB access, server or credentials.

**Contract.** Supply `parseRules(input: unknown)` and `matches(rule: Rule, attributes: Attributes): boolean` in backend/src/engine/targeting.ts. A rule carries an attribute, operator, comparison operand and boolean return value. Attributes map names to string, finite number or boolean values. Export the concrete Rule type with a boolean value field. The parser returns an ordered Rule array or throws a validation error with field paths that the management API can report. Keep matching side-effect free and independent of Express and Mongoose.

**Acceptance.** Define strict types and limits for equals, not equals, contains, greater than, less than and in list. Reject unsupported operators, malformed operands and unsafe keys. Clarify handling of missing attributes, inherited properties, empty lists, mixed types, case sensitivity and overlapping rules. Record genuine debugging observations. Verify the first matching rule wins, including a false value. Preserve disabled → blocked → allowed → rules → percentage order. Invalid stored configurations must fail to the supplied default.

**Handoff.** Use Code0 directly for the parser, matcher and edge-case debugging. Leave the implementation in backend/src/engine/targeting.ts. Run `npm run typecheck -w backend` with Node 24 and record the actual prompt, suggestions, changes, sample results and remaining concerns in entry 3 of [the experience log](../CODE0_EXPERIENCE.md). Leave storage, API and evaluator wiring to the subsequent integration review. Keep formal test creation for Activity 5.

## 4. API key authentication and resource isolation review — completion reported

**Problem.** An evaluation credential must never grant management privileges or cross projects.

**Contract.** Review the evaluation middleware, management guards, key lifecycle and scoped queries with Code0. A verified bearer key yields only its bound project, environment and key identity. Body parameters cannot override scope. Record the reviewed paths, findings, fixes and residual risks in docs/KEY_REVIEW.md.

**Acceptance.** Check high-entropy generation, digest-only storage, safe prefixes, one-time display, rotation, revocation, archived resources, request limits and sanitized errors. Demonstrate rejected missing, malformed, revoked, expired-session and wrong-scope requests using isolated credentials. Verify both single and bulk endpoints, and probe cross-owner resource access. Never save raw keys in evidence.

## 5. Automated test creation and debugging — completion reported

**Problem.** Prove the release path works across the evaluator, HTTP layer, UI and demo.

**Contract.** Author tests with Code0 in backend/tests/, frontend/tests/, packages/sdk/tests/ and e2e/. Follow [the verification matrix](../TESTING.md), use Vitest, Supertest, Testing Library and Playwright, and isolate test data. No test-only production authentication bypasses.

**Acceptance.** Cover all listed unit and integration cases and seven browser workflows. Reject accidental use of production storage before writes. Debug failures, record observations and actual rerun results. Run lint, type checking, unit/integration, browser and build commands. Commit no traces with credentials. Codex will independently re-run the checks and verify the fixes.
