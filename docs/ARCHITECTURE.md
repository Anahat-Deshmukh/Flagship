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

The [engine contract](../backend/src/engine/contracts.ts) shares the public evaluation types with the server SDK. The management [preview route](API.md#preview-a-rollout) resolves the owner, active project, active flag and embedded environment before passing plain data to the [boolean evaluator](../backend/src/engine/evaluate.ts). The caller may simulate a different percentage. It cannot supply a flag key, replace the stored switch, or inject a different environment through the request body. Unsupported attribute rules fall back until Code0 activity 3. The external evaluation API remains pending.

The [rollout module](../backend/src/engine/rollout.ts) hashes the UTF-8 JSON array of flag key, stable environment ID and unmodified user ID using SHA-256. It reads the first eight digest bytes as an unsigned big-endian integer and reduces it modulo 10,000 before converting to Number. The environment label, release percentage and clock never affect the bucket. Distinct inputs can share a bucket. This predictable assignment is for rollout selection and must never authorize access.

A percentage is valid if it is finite, in the inclusive range 0 to 100, and survives a round trip through integer hundredths. Bucket values strictly below the resulting threshold qualify. The same precision check runs in Zod, the active Mongoose configuration and the evaluator. History may hold an older value that cannot be reactivated. Changing the encoding or bucket algorithm would reassign users.

## Ownership and errors

Resolve the management identity server-side from a verified session. Every lookup must bind the actor and the relevant parent resources. Return the same 404 for a missing and an inaccessible resource. An external evaluator must derive its entire scope from the API key. Only validated primitive values may reach query filters. Return safe error codes and avoid logging bodies, cookies or authorization headers.
