# MongoDB schema design and indexing

The candidate's original Code0 draft is preserved in `284187d`. This document describes the integrated models in [backend/src/models](../backend/src/models). Use a fresh dedicated database. No migrations have run. A database already populated from the draft would need a separately reviewed migration for IDs, flag settings and indexes.

## Model summary

| Collection   | Data and isolation                                                                                                                                                                                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users        | Normalized lowercase email, display name and bcrypt password hash. Ordinary queries exclude the hash. Only the credential lookup selects it.                                                                                                                                                        |
| projects     | Owner ID, name, description, archive marker, edit version and embedded environments. Each environment has its own generated ObjectId, name and project-local key.                                                                                                                                   |
| flags        | One shared definition per project/key, metadata, archive marker, metadata version and one embedded configuration per environment. Each configuration holds a stable environment ID, its own version, switch, rollout, on/off and fallback values, allowlist, blocklist and ordered targeting rules. |
| flagversions | Previous configuration snapshots, scoped to a project, flag and environment. Records include the actor who superseded the version and the time. The current version lives in the flag.                                                                                                              |
| apikeys      | Project and embedded environment IDs, key name, public prefix, hidden SHA-256 digest, creation time and revocation time. The server issues each random secret once.                                                                                                                                 |
| audits       | Actor ID, project ID, optional environment ID, action, resource ID, explicitly constructed before/after values and timestamp. Key events use metadata only.                                                                                                                                         |
| metrics      | UTC day, project, environment, enabled and disabled counts. No user-level data.                                                                                                                                                                                                                     |
| securities   | Expiring session ID digests and HMAC-keyed authentication attempt counters, with distinct ID prefixes.                                                                                                                                                                                              |

Mongoose stores dates as BSON dates. The API serializes them as ISO strings. The management adapter exposes IDs as strings. There is no standalone Environment collection. Environment IDs reference subdocuments. Mongoose references describe relationships and do not provide foreign-key enforcement. Validated rule arrays are part of each current and historical configuration. Successful API decisions increment daily counters. Simulations and fallbacks are excluded.

## Constraints and updates

- The application creates the three environments and their parent in a single insert. A project edit matches owner, active state and expected version. Environment creation additionally requires that no existing embedded key matches. A document validator catches duplicates on creation. A multikey unique index would not enforce distinct keys inside a single project's array.
- The service creates disabled configurations for every existing environment when adding a flag. Adding an environment also updates all flags in the project, including archived flags. These writes share a transaction. New settings start at version 1 and remain disabled until explicitly enabled.
- A release transaction updates the internal project releaseRevision to serialize with environment creation and archive. It checks the owner, active state and relevant environment membership. This does not change the client-visible project edit version. This simple strategy trades concurrent writes within one project for consistent state across collections.
- A metadata edit checks flag.version. A configuration edit checks both environment ID and configuration version in one array element, replaces only that element and appends the superseded snapshot and audit event in the same transaction. Rollback copies a historical snapshot into a new version. Active settings enforce at most two decimal places in rollout percentages. Historical snapshots retain legacy precision for exact audit history. Correct an invalid current value with an explicit percentage edit. Rollback rejects an invalid target. History is append-only through the application. Restrict direct database access separately.
- The unique flag index covers archived definitions. Archival reserves the key for restoration. The active lookup excludes archived flags. An attempt to reuse the key returns 409. Another project may use the same key.
- The service checks raw configuration values before a write can cast them or supply defaults. It rejects duplicate matches for the requested environment and validates rollback snapshots before copying them. Only declared configuration fields reach the response, new history records and new audit events. Existing audit events remain unchanged.
- Project and environment ownership are checked in the application. A missing or inaccessible resource returns 404. A stale write returns 409. A failed transaction leaves no partial configuration, version or audit update.
- Key rotation revokes the previous credential and creates the replacement in one transaction. Listing keys never selects the digest. A lookup checks the credential digest, revocation, parent project and environment together before evaluation. The internal demo credential is restricted further. See [the review](KEY_REVIEW.md).

## Index definitions

The application binds the schemas to the cached Mongoose connection. It waits for [model initialization](<https://mongoosejs.com/docs/api/model.html#Model.init()>) before handling data requests. MongoDB also creates its standard unique _id index on each collection. In the table below, a leading minus means descending order.

| Collection   | Fields in order                                                | Why                                                                                                               |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| users        | email, unique                                                  | Login by canonical email and rejection of duplicate registrations.                                                |
| projects     | owner, archived, -createdAt, -_id                              | Page current projects in a stable order. Single-project lookup already has _id.                                   |
| flags        | project, key, unique                                           | Resolve one definition and enforce uniqueness under concurrent creation.                                          |
| flags        | project, archived, -createdAt, -_id                            | Page active or archived flags by date in either direction.                                                        |
| flags        | project, archived, name, _id                                   | Stable alphabetical sorting. Literal substring search and tag filters can still scan the project's matching rows. |
| flagversions | project, flag, snapshot.environment, -snapshot.version, unique | Resolve one prior version or page the history newest first.                                                       |
| apikeys      | digest, unique                                                 | Support a single-key lookup. Revocation and parent status still require a service check.                          |
| apikeys      | project, environment, -createdAt, -_id                         | List scoped key metadata in creation order.                                                                       |
| audits       | projectId, -timestamp, -_id                                    | Newest activity across all environments.                                                                          |
| audits       | projectId, environmentId, -timestamp, -_id                     | Newest activity filtered to one environment.                                                                      |
| projects     | owner, demo, unique for active demos                           | Prevent concurrent creation of duplicate demo projects for one owner.                                             |
| metrics      | project, environment, day, unique                              | One counter document per environment per UTC day and a bounded dashboard range scan.                              |
| metrics      | day, TTL of 30 days                                            | Expire old daily aggregates.                                                                                      |
| securities   | expiresAt, absolute TTL                                        | Remove expired session revocations and authentication budgets asynchronously. Lookup uses the built-in ID index.  |

The draft's extra project/key/archive index, single-field project flag index and actor-first audit indexes do not serve an additional query here. The application never drops obsolete indexes automatically.

## Operational limits

Management requires [transaction-capable MongoDB](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/). Use Atlas or a replica set. The optional local helper is a single development node. Run operations inside each [Mongoose transaction](https://mongoosejs.com/docs/transactions.html) sequentially. Environments are expected to be few. Adding an environment updates every flag, and embedding configurations increases document size. Revisit this design for projects with very large environment counts or heavy concurrent writes.

See [verification results](../TESTING.md) for the disposable database checks.
