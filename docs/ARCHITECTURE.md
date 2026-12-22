# Architecture

Flagship has two independent trust boundaries. The console manages releases with a signed session. Applications evaluate a context with one environment credential. Both paths use the same [TypeScript engine](../backend/src/engine/evaluate.ts).

```mermaid
flowchart LR
  Web[React console] -->|Cookie and JSON| M[Management routes]
  M --> Guard[Session and owner checks]
  Guard --> Release[Release services]
  Guard --> Shop[Orbit Store bridge]
  Shop --> SDK[Server SDK]
  Client[Consumer server] --> SDK
  SDK -->|Bearer key| E[Evaluation routes]
  E --> Scope[Active key and parent lookup]
  Scope --> Read[Scoped settings]
  Release -->|Preview| Engine[Pure evaluator]
  Read --> Engine
  Read -->|Increment daily counters| DB[(MongoDB replica set)]
  Release -->|Transactions| DB
  Read --> DB
```

## Runtime

[api/index.ts](../api/index.ts) re-exports the Express app. [local.ts](../backend/src/local.ts) alone binds the local HTTP port. Environment parsing runs at startup. The first database request initializes a shared connection promise and waits for indexes. A failed initialization releases the connection and clears the promise for retry. Each warm instance has a pool of at most five connections with zero minimum and a 60-second idle timeout. Capacity planning must include simultaneous instances.

The frontend uses relative /api URLs. Vite proxies them locally and Vercel rewrites them in production. React Router loads the authenticated console, guide and feature screens on demand. Chart code loads only for a populated report. TanStack Query caches management reads for 30 seconds, invalidates after writes and clears the cache on sign-out or session expiry. Live store requests refresh Development counts. Flag search is debounced. Audit, history, flag and key pages use bounded queries.

## Change and recovery

```mermaid
sequenceDiagram
  participant UI as Console
  participant API as Express
  participant DB as MongoDB
  UI->>API: Edit or roll back with expected configuration version
  API->>API: Validate origin, session, input and confirmation
  API->>DB: Begin transaction and claim active owned project
  API->>DB: Read flag and selected environment
  opt Rollback
    API->>DB: Load scoped target snapshot
  end
  alt Version conflict or invalid settings
    API->>DB: Abort
    API-->>UI: 409 and refresh
  else Accepted
    API->>DB: Save prior snapshot, increment version, append audit event
    API->>DB: Commit
    API-->>UI: New current configuration
  end
```

The project release revision serializes related writes with archive and environment creation. Project edits, flag metadata and environment settings have separate public versions. A rollback keeps every previous version. The [database guide](DATABASE.md) describes uniqueness, transactional boundaries and migration limits.

## Decision path

[Rollout](../backend/src/engine/rollout.ts) hashes the UTF-8 JSON array of flag key, stable environment ID and exact user ID with SHA-256. It reads the first 64 bits as an unsigned big-endian integer and takes the remainder modulo 10,000. The threshold uses exact hundredths of a percent. A bucket of 1,250 misses 12.50% and qualifies at 12.51%. Increasing the percentage preserves all previously eligible users when other inputs are unchanged.

The evaluator validates the snapshot first, then applies the switch, blocklist, allowlist, first matching rule and percentage in order. The [API contract](API.md) distinguishes branch selection from the returned boolean. A single preview validates once for up to 10,000 synthetic users. A real evaluation uses a project-scoped aggregation that projects only the requested environment and rejects oversized bulk results. Missing or ambiguous settings yield a safe default. There is no shared cache of private keys or flag decisions.

## Measurements and failure modes

Each real API request increments enabled and disabled counts for one UTC day with a single upsert. Counters contain no context attributes or user IDs. Analytics show the last 14 days and the TTL index expires daily rows after 30 days. TTL removal is asynchronous. Store visits count as actual API traffic, even though shoppers are synthetic. Simulations and fallbacks do not count. Counter failures log a generic warning and can undercount.

The SDK uses bounded requests and rejects redirects. Boolean helpers return caller defaults on transport errors. The storefront instead uses the throwing method and surfaces an error or reconnection action. It always calls the configured origin in production. A protected preview or unreachable origin can prevent this server-to-server request. See [deployment checks](DEPLOYMENT.md).
