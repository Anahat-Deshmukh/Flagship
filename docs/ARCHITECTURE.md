# Architecture

## Running foundation

React handles the landing page and local preview. Changing a preview setting updates React state for that environment. Nothing is sent to a database. The lazy-loaded guide runs a TanStack Query readiness request. Vite forwards /api to Express during local development. The deployed design uses a single origin and a Vercel Function.

Express applies Helmet, an exact CORS origin, rate limits, a 32 KB JSON limit and a centralized error response. The health endpoint requires no database. Readiness pings MongoDB using a cached Mongoose connection. A failed first handshake releases the pending connection so another request can retry. Only the local entry point starts a listener.

## Management integration after the first handoff

The [store contract](../backend/src/contracts/management.ts) describes values returned to services without imposing a MongoDB layout. Supply the real store as the third argument of createApp in backend/src/index.ts once reviewed models are available. Make that dependency required at integration. Management routes use /api/manage so browser-specific write checks do not affect external server callers. The session middleware verifies a short-lived JWT and reloads the account before handling a protected request. Account output is explicitly projected.

Map only validated input to database operations. The store must create each project together with its default environments, bind updates to an owner and a current version, and distinguish missing resources from stale edits without disclosing another owner's data. Management routes are deliberately unmounted in this checkpoint.

## Intended data flow

```mermaid
flowchart LR
    Web["React console"] -->|Cookie and origin check| Management["Management router"]
    Server["Application server"] --> SDK["Node SDK"]
    SDK -->|Scoped key| External["Evaluation router"]
    Demo["Storefront"] --> Bridge["Restricted demo bridge"]
    Bridge --> External
    Management --> Services["Account and project services"]
    Management --> Playground["Playground"]
    Playground --> Engine["Pure evaluator"]
    External --> Engine
    Services --> Store["Mongoose repositories"]
    Playground --> Store
    External --> Store
    Store --> DB[("MongoDB Atlas")]
```

## Model requirements for Code0 1

These are domain relationships and access requirements. The candidate decides the persistence design and indexes.

- A user owns projects. Public accounts must exclude authentication material. The login path needs a normalized email lookup and a password hash.
- A project has a distinct identifier and starts with Development, Staging and Production. Custom environments are local to that project. Archive hides a project from operations and evaluations.
- A boolean feature flag has one project-wide key and metadata. Its enabled state, rollout, explicit users, targeting rules and on/off values vary independently by environment.
- A flag configuration has a current version and a restorable history. A rollback creates a fresh version. Concurrent writes must check the version the client last read.
- An evaluation key authorizes one environment. Issuance returns the raw secret once. Only a digest and safe metadata may persist.
- An audit entry describes the actor, action, project, relevant environment, resource, safe before/after values and time.
- Evaluation counts, if included, must be aggregated with bounded retention. Playground traffic never counts as real traffic.

See [checkpoint 1](CODE0.md) for expected deliverables. Select a consistent approach to project creation, config version updates and corresponding audit writes. Document any replica set dependency. No collections or indexes are provisioned by the foundation.

## Ownership and errors

Resolve the management identity server-side from a verified session. Every lookup must bind the actor and the relevant parent resources. Return the same 404 for a missing and an inaccessible resource. An external evaluator must derive its entire scope from the API key. Only validated primitive values may reach query filters. Return safe error codes and avoid logging bodies, cookies or authorization headers.
