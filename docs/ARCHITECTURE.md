# Architecture

## Running foundation

React handles the landing page and local preview. Changing a preview setting updates React state for that environment. Nothing is sent to a database. The lazy-loaded guide runs a TanStack Query readiness request. Vite forwards /api to Express during local development. The deployment plan uses a single origin and a Vercel Function.

Express applies Helmet, an exact CORS origin, rate limits, a 32 KB JSON limit and a centralized error response. The health endpoint requires no database. Readiness pings MongoDB using a cached Mongoose connection. A failed first handshake releases the pending connection so another request can retry. Only the local entry point starts a listener.

## Management API

The composition root creates the database provider and Express app. The lazy provider binds all models to one connection and waits for the indexes. The [management store](../backend/src/storage/management.ts) implements the [contract](../backend/src/contracts/management.ts). Its public projections strip secret fields and return string IDs and ISO timestamps. Session middleware verifies the cookie and reloads the account before protected operations.

The API mounts at /api/manage. Strict Zod parsing precedes service operations. The [project scope helpers](../backend/src/storage/scope.ts) enforce active ownership and environment membership. Release writes, history and audit use MongoDB transactions. See [database design](DATABASE.md) for consistency, index coverage and scaling limits.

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

## Evaluation boundary

The [engine contract](../backend/src/engine/contracts.ts) shares the public evaluation types with the server SDK. Future adapters must resolve an active project and stable environment ID before passing plain data into the evaluator. Bucket assignment, rule matching and HTTP evaluation are pending the next checkpoints.

## Ownership and errors

Resolve the management identity server-side from a verified session. Every lookup must bind the actor and the relevant parent resources. Return the same 404 for a missing and an inaccessible resource. An external evaluator must derive its entire scope from the API key. Only validated primitive values may reach query filters. Return safe error codes and avoid logging bodies, cookies or authorization headers.
