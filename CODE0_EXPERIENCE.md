# Frigga Cloud Code0 experience

Activity 1 was reported complete by the candidate. The original handoff is preserved in Git. Separate evidence from the Code0 session and independent integration checks appears below. Activities 2–5 remain pending.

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

## 2. Deterministic feature rollout engine implementation

| Field                             | Record  |
| --------------------------------- | ------- |
| Development activity              | Pending |
| Problem statement                 | Pending |
| Actual Code0 prompt used          | Pending |
| Code0 assistance received         | Pending |
| Changes made independently        | Pending |
| Verification performed            | Pending |
| Actual test result                | Pending |
| Final outcome                     | Pending |
| Relevant Git commit, if available | Pending |

## 3. Targeting rule validation and edge-case debugging

| Field                             | Record  |
| --------------------------------- | ------- |
| Development activity              | Pending |
| Problem statement                 | Pending |
| Actual Code0 prompt used          | Pending |
| Code0 assistance received         | Pending |
| Changes made independently        | Pending |
| Verification performed            | Pending |
| Actual test result                | Pending |
| Final outcome                     | Pending |
| Relevant Git commit, if available | Pending |

## 4. API key authentication and resource isolation review

| Field                             | Record  |
| --------------------------------- | ------- |
| Development activity              | Pending |
| Problem statement                 | Pending |
| Actual Code0 prompt used          | Pending |
| Code0 assistance received         | Pending |
| Changes made independently        | Pending |
| Verification performed            | Pending |
| Actual test result                | Pending |
| Final outcome                     | Pending |
| Relevant Git commit, if available | Pending |

## 5. Automated test creation and debugging

| Field                             | Record  |
| --------------------------------- | ------- |
| Development activity              | Pending |
| Problem statement                 | Pending |
| Actual Code0 prompt used          | Pending |
| Code0 assistance received         | Pending |
| Changes made independently        | Pending |
| Verification performed            | Pending |
| Actual test result                | Pending |
| Final outcome                     | Pending |
| Relevant Git commit, if available | Pending |
