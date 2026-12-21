# MongoDB Schema Design and Indexing

This document describes the Mongoose models, document relationships, indexes, and the consistency strategy for the Flagship persistence layer.

## Model Summary

| Collection | Key Fields | Isolation |
| ---------- | ---------- | ---------- |
| **users** | `_id`, `name`, `email`, `passwordHash`, `createdAt`, `updatedAt` | Global — email is globally unique (normalized lowercase). |
| **projects** | `_id`, `name`, `description`, `owner`, `version`, `archived`, `createdAt`, `updatedAt` | Per-owner — every query binds `ownerId`. Archived projects are excluded from active list views. |
| **environments** | `_id`, `name`, `key`, `projectId` | Local to a project — key uniqueness enforced within one project only; projects own their environments. |
| **flags** | `_id`, `projectId`, `environmentId`, `key`, `name`, `enabled`, `rollout`, `onValue`, `offValue`, `version`, `archived`, `createdAt`, `updatedAt` | Composite isolation — `(projectId, environmentId)` defines the flag’s scope; compound unique index on `(projectId, key)` prevents duplicate flag keys within a project. |
| **audits** | `_id`, `actor`, `action`, `projectId`, `environmentId`, `resource`, `beforeValue`, `afterValue`, `timestamp` | Per-action — each record captures the actor and parent resources at write time. |

## Document Relationships

| From → To | Type | Enforcement |
| --------- | ---- | ----------- |
| `projects.owner → users._id` | Reference (`ref: 'User'`), required | MongoDB FK-style validation; application layer ensures an owner exists before project creation. |
| `flags.project → projects._id` | Reference (`ref: 'Project'`), required | Indexed; enforcement at write time via compound unique index. |
| `flags.environment → environments._id` | Reference (`ref: 'Environment'`), required | Indexed; scoped to one environment per flag. |
| `environments.project → projects._id` | Embedded sub-document within project | Part of the `environments` array on the Project document; lifecycle tied to the parent. |
| `audits.projectId → projects._id` | Reference (`ref: 'Project'`), required | Indexed; every audit entry is traceable to a project. |
| `audits.environmentId → environments._id` | Reference (`ref: 'Environment'`), nullable | When an audit concerns a specific environment, otherwise `null`. |

## Indexing Decisions and Query Justification

| Collection | Index | Query Pattern | Rationale |
| ---------- | ----- | ------------- | --------- |
| **users** | `{ email: 1 }` (unique) | `findCredential(email)` — login path | MongoDB enforces uniqueness at write time. Concurrent duplicate-email inserts raise a duplicate-key error that the store translates to `null` from `createAccount`. |
| **users** | `{ email: 1, version: 1 }` (compound, optional) | Future-versioned credential queries not needed at launch. Kept simple. |
| **projects** | `{ owner: 1, archived: 1 }` | `listProjects(ownerId)` — filter non-archived, scope to owner | Allows the active-project list to skip archived documents in a single index intersection; every project query binds `ownerId`. |
| **projects** | `{ owner: 1, name: 1 }` | `findOwned(ownerId, projectId)` — ownership lookup + project-name match | Fast path for the common ownership-scoped lookup; avoids a collection scan when the caller already knows the owner. |
| **projects** | `{ 'environments.key': 1, owner: 1 }` | Environment key lookup within a project | Environments are local to a project; this index speeds up `projectEnvironments.findOne({ key })` when the owner is known. |
| **flags** | `{ project: 1, key: 1 }` (unique) | `findByProjectKey(projectId, key)` — resolve an active flag by project and key | The single most critical constraint. Prevents duplicate feature flag keys within a project, even under concurrent writes. MongoDB’s unique index serialises the insert, and a duplicate raises an error that the service translates to a 409 `DUPLICATE_KEY` (or the management contract’s `duplicateEnvironment`-style handling). |
| **flags** | `{ environment: 1, key: 1 }` | List/search flags for a given environment | Flags vary independently by environment; this index supports listing/searching flags scoped to one environment. |
| **flags** | `{ project: 1, key: 1, archived: 1 }` | Exclude archived flags from active flag queries | Compound with the unique index allows archived flags to coexist with active keys (same key, different archived state) while keeping active queries efficient. |
| **flags** | `{ environment: 1, archived: 1 }` | Page flags by environment newest first | Supports `findByEnvironment` pagination sorted by creation time. |
| **audits** | `{ actor: 1, projectId: 1 }` | Find audit entries by actor and project | Enables admin / debugging views of "what did this user do in this project". |
| **audits** | `{ projectId: 1, actor: 1 }` | Reverse order — actor first, then project | Supports both query patterns without needing a collection scan. |

## Project and Environment Isolation

- **Ownership**: Every project is bound to a `User` via `owner`. All CRUD operations in the management routes receive the authenticated `account.id` as `ownerId`. The `findOwned` static method enforces that a project returned is owned by the requesting user; otherwise `null` is returned (the same 404 shown for missing projects — see `management.ts` contract).
- **Archived state**: A project or flag can be set `archived: true`. Archived projects are automatically excluded from `listActive` and active-flag queries. The archive flag is a soft-delete — the document remains, audit entries are retained, and restoration is possible by setting `archived: false`.
- **Environment independence**: Environments are local to a project. A flag’s `environment` reference points to an Environment document that lives inside the owning project’s `environments` array. Changing an environment in one project does not affect another project’s environments. The `Environment` standalone model exists for cases where a flag needs to reference an environment without the full Project context.

## Timestamp Management

- All five schemas use Mongoose `timestamps: true`, which auto-populates `createdAt` and `updatedAt` as UTC ISO strings.
- The `Audit` model only exposes `timestamp` (it uses `['createdAt']` to avoid a duplicate `updatedAt` field, since audits are append-only).
- Version increments on Project are handled atomically via `findOneAndUpdate` with `$inc: { version: 1 }`. The update only succeeds when the current `version` matches the client-supplied `expectedVersion`; otherwise MongoDB returns `null` (stale write detection).

## Prevention of Duplicate Feature Flag Keys

- The compound unique index `{ project: 1, key: 1 }` on the `Flag` collection is the sole enforcement mechanism. It applies at the MongoDB storage layer, so even with concurrent requests, only one document with the same `(project, key)` pair can exist.
- Application-side duplicate detection is **not** required because MongoDB’s unique index serialises writes to that key combination. If two requests race, the second receives a `MongoServerError: E11000 duplicate key error`, which the service layer catches and maps to a `409` conflict response consistent with the management contract (`duplicateEnvironment` pattern).
- Archived flags can share a key with an active flag because the compound index includes `archived: 1` (see `{ project: 1, key: 1, archived: 1 }`). This allows a flag to be re-used after archival without violating uniqueness.

## TypeScript Compatibility

- All schemas are typed via Mongoose’s generic parameters: `mongoose.Schema<TDocument, TModel>`.
- Interface definitions (`UserDocument`, `ProjectDocument`, `FlagDocument`, `EnvironmentDocument`, `AuditRecord`) mirror the contract interfaces from `backend/src/contracts/management.ts` (Account, Project, Environment) and extend them with persistence fields (`_id`, `version`, timestamps).
- The `static` methods return `Promise<...>` typed to the interface, so callers get full type safety without casting.
- Running `npm run typecheck -w backend` will validate that the model exports match the expected shapes.

## Verification Checklist

- [ ] Run `npm run typecheck -w backend` — all model interfaces compile without errors.
- [ ] Run `npm run lint` — no lint violations in the model files.
- [ ] Run `npm run format:check` — files are prettier-formatted.
- [ ] Index rationale documented per collection (above).
- [ ] Compound unique index on `(project, key)` tested manually (or via a one-off integration) to confirm duplicate-key rejection.
- [ ] Ownership isolation confirmed: querying a project with a foreign `ownerId` returns `null`.
- [ ] Archived state exclusion confirmed: `listActive` with `archived: false` omits archived documents.
