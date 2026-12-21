# HTTP API

Use the same origin as the web app. Development requests under /api on port 5173 proxy to the loopback API on port 5050 by default.

## Available now

| Method and path | Response                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------- |
| GET /api/health | 200 with status ok if the process is responding                                                |
| GET /api/ready  | 200 with status ready after replica set or Atlas connectivity and model initialization, or 503 |

See [OpenAPI](openapi.json) for the current endpoints. Responses use no-store. Errors have an error object with code, message and optional fields. JSON input is limited to 32 KB. Rate limit violations return 429.

```sh
curl -i http://localhost:5173/api/health
curl -i http://localhost:5173/api/ready
```

## Management API

The [management router](../backend/src/routes/management.ts) is mounted under `/api/manage`. The table uses paths relative to this prefix.

| Method and relative path                | JSON input or query             | Success                                |
| --------------------------------------- | ------------------------------- | -------------------------------------- |
| POST /auth/register                     | name, email, password           | 201, public account and session cookie |
| POST /auth/login                        | email, password                 | 200, public account and session cookie |
| POST /auth/logout                       | Empty object                    | 204, browser cookie cleared            |
| GET /account                            | None                            | 200, signed-in account                 |
| PATCH /account                          | name                            | 200, updated account                   |
| GET /projects                           | page, limit, defaults 1 and 20  | 200, items, page, limit and total      |
| POST /projects                          | name, optional description      | 201, project with three environments   |
| GET /projects/{projectId}               | None                            | 200, project with environments         |
| PATCH /projects/{projectId}             | version and name or description | 200, updated project                   |
| POST /projects/{projectId}/archive      | version                         | 204, archived                          |
| POST /projects/{projectId}/environments | version, name, key              | 201, updated project                   |

All management writes require application/json, an Origin matching CLIENT_URL and X-Flagship-Client set to web. Passwords require at least 12 characters and at most 72 UTF-8 bytes. Email and environment keys are normalized to lowercase. The browser uses a one-hour HttpOnly SameSite=Lax cookie with Secure in production. Logout clears the local cookie. A copied token remains valid until expiry while the account exists.

An absent or expired session returns 401. A failed origin or custom header check returns 403. Missing, archived or inaccessible projects return 404. Stale project versions, duplicate accounts and duplicate environment keys return 409. The service passes the signed-in owner to every project operation. The MongoDB adapter includes the owner and active state in project queries.

## Release management

All paths below are relative to `/api/manage/projects/{projectId}` and require the session cookie. IDs are 24 hexadecimal characters. Collection responses include items, total, page and limit. Page starts at 1 and limit defaults to 20 with a maximum of 100.

| Method and path                                            | Input                                                      | Result                                                                               |
| ---------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| GET /flags                                                 | Optional q, tag, archived, environmentId, enabled and sort | Flag page. Enabled filtering requires environmentId. Sort by newest, oldest or name. |
| POST /flags                                                | key, name, optional description and tags                   | 201 with a disabled configuration per environment                                    |
| GET /flags/{flagId}                                        | None                                                       | Shared metadata and current configurations, including archived definitions           |
| PATCH /flags/{flagId}                                      | Flag version and at least one of name, description or tags | Updated metadata and incremented flag version                                        |
| POST /flags/{flagId}/archive or /restore                   | Flag version                                               | Updated definition. An archived key remains reserved.                                |
| PATCH /flags/{flagId}/environments/{environmentId}         | Configuration version and changed settings                 | Updated configuration                                                                |
| POST /flags/{flagId}/environments/{environmentId}/preview  | userId, optional rollout and defaultValue                  | Simulated decision for one user, with no persisted edits                             |
| GET /flags/{flagId}/environments/{environmentId}/history   | Page parameters                                            | Current configuration and prior versions newest first                                |
| POST /flags/{flagId}/environments/{environmentId}/rollback | Current configuration version and targetVersion            | Historical values with a new version                                                 |
| GET /environments/{environmentId}/keys                     | Page parameters                                            | Metadata for active and revoked keys                                                 |
| POST /environments/{environmentId}/keys                    | name                                                       | 201 with key metadata and one-time secret                                            |
| POST /environments/{environmentId}/keys/{keyId}/rotate     | Empty object                                               | 201 with replacement metadata and one-time secret                                    |
| POST /environments/{environmentId}/keys/{keyId}/revoke     | Empty object                                               | 204 on revocation                                                                    |
| GET /audit                                                 | Optional environmentId and page parameters                 | Activity page newest first                                                           |

For production configuration edits, rollbacks and key changes, include `confirmProduction: true`. Archiving or restoring a flag with its production switch on also needs confirmation. The client must ask for it explicitly. A missing confirmation returns 409. Keys cannot authenticate management requests.

Each configuration has its own version independent of metadata. For example, send this body to the environment PATCH endpoint for an initial development edit.

```json
{ "version": 1, "enabled": true, "rollout": 12.5, "allowlist": ["early-user"] }
```

Rollout accepts 0 through 100 with at most two decimal places. Other editable fields are onValue, offValue, fallbackValue and blocklist. Attribute rules are pending. A stale version returns 409. Reload the current state before retrying. An edit that retains a legacy percentage with excessive precision returns 409 INVALID_ROLLOUT. Supply a valid percentage in a new edit. History preserves the original value and rejects attempts to activate it again.

History, edits and rollback require one current configuration per flag and environment. A missing configuration returns 404. Multiple matches return 409 `DUPLICATE_CONFIGURATION`. A malformed stored configuration or snapshot can cause a management read or write to return 409 `INVALID_CONFIGURATION`. These conflicts require data repair. Retrying the same write will leave the flag unchanged. Preview uses the caller's fallback for missing, ambiguous or invalid settings.

## Preview a rollout

Send a session-authenticated POST to `/api/manage/projects/{projectId}/flags/{flagId}/environments/{environmentId}/preview` with the same origin, JSON and header requirements as other management requests.

```json
{ "userId": "user-123", "rollout": 12.5, "defaultValue": false }
```

Only userId is required. It must contain a non-whitespace character and be at most 128 UTF-16 code units. Exact case and surrounding spaces are significant. Omit rollout to use the saved setting. A preview cannot enable a disabled flag or override a blocklist. It never changes configuration, versions, audit entries or evaluation counts.

The response contains simulated set to true, flagKey, environment key, configuration version, timestamp, reason, enabled, value and bucket. Enabled indicates selection of the on branch. Value is the configured boolean for the selected branch. A disabled flag, blocked user or ineligible bucket returns offValue. A blocklist wins over an allowlist. Bucket is an integer from 0 to 9999 for a percentage decision and null otherwise.

A missing or malformed configuration within an authorized active flag yields FALLBACK with the caller's defaultValue or false. Version and bucket are null in that case. Preview validates the saved configuration before applying an override. Invalid requests return 400. Foreign or archived resources return 404. Attribute matching is pending the next checkpoint.

## Evaluation contract for a later phase

POST /api/v1/evaluate accepts a flagKey, userId, optional scalar attributes and boolean defaultValue. POST /api/v1/evaluate/all accepts a user context for the active flags in one environment. Both require an environment-scoped bearer key from a trusted server. Never ship credentials to a browser. These routes are pending.

A valid configuration is evaluated in this order.

1. A disabled flag returns its off value.
2. A blocked user receives the off value even if also listed as allowed.
3. An explicitly allowed user receives the on value.
4. The first matching targeting rule returns its own boolean.
5. The deterministic percentage threshold selects the on or off value.

If no valid active configuration exists, use the request fallback, defaulting to false. Authentication failures and malformed requests are HTTP errors. A successful single evaluation includes flagKey, enabled, value, reason, environment, version and an ISO timestamp. See [the SDK types](../packages/sdk/src/index.ts).
