# HTTP API

Use the same origin as the web app. Development requests under /api on port 5173 proxy to the loopback API on port 5050 by default.

## Process and database health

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

All management writes require application/json, an Origin matching CLIENT_URL and X-Flagship-Client set to web. Passwords require at least 12 characters and at most 72 UTF-8 bytes. Email and environment keys are normalized to lowercase. The browser uses a one-hour HttpOnly SameSite=Lax cookie with Secure in production. On logout the server stores a digest of the token ID until expiry and clears the cookie. All instances check revocation. Login and registration share 15 attempts per client per fixed 15-minute window.

An absent or expired session returns 401. A failed origin or custom header check returns 403. Missing, archived or inaccessible projects return 404. Stale project versions, duplicate accounts and duplicate environment keys return 409. The service passes the signed-in owner to every project operation. The MongoDB adapter includes the owner and active state in project queries.

## Release management

All paths below are relative to `/api/manage/projects/{projectId}` and require the session cookie. IDs are 24 hexadecimal characters. Collection responses include items, total, page and limit. Page starts at 1 and limit defaults to 20 with a maximum of 100.

| Method and path                                            | Input                                                             | Result                                                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| GET /flags                                                 | Optional q, tag, archived, environmentId, enabled and sort        | Flag page. Enabled filtering requires environmentId. Sort by newest, oldest or name. |
| POST /flags                                                | key, name, optional description and tags                          | 201 with a disabled configuration per environment                                    |
| GET /flags/{flagId}                                        | None                                                              | Shared metadata and current configurations, including archived definitions           |
| PATCH /flags/{flagId}                                      | Flag version and at least one of name, description or tags        | Updated metadata and incremented flag version                                        |
| POST /flags/{flagId}/archive or /restore                   | Flag version                                                      | Updated definition. An archived key remains reserved.                                |
| PATCH /flags/{flagId}/environments/{environmentId}         | Configuration version and changed settings                        | Updated configuration                                                                |
| POST /flags/{flagId}/environments/{environmentId}/preview  | userId, optional attributes, rollout, sampleSize and defaultValue | Simulated decision for one user, with no persisted edits                             |
| GET /flags/{flagId}/environments/{environmentId}/history   | Page parameters                                                   | Current configuration and prior versions newest first                                |
| POST /flags/{flagId}/environments/{environmentId}/rollback | Current configuration version and targetVersion                   | Historical values with a new version                                                 |
| GET /environments/{environmentId}/keys                     | Page parameters                                                   | Metadata for active and revoked keys                                                 |
| POST /environments/{environmentId}/keys                    | name                                                              | 201 with key metadata and one-time secret                                            |
| POST /environments/{environmentId}/keys/{keyId}/rotate     | Empty object                                                      | 201 with replacement metadata and one-time secret                                    |
| POST /environments/{environmentId}/keys/{keyId}/revoke     | Empty object                                                      | 204 on revocation                                                                    |
| GET /audit                                                 | Optional environmentId and page parameters                        | Activity page newest first                                                           |

For production configuration edits, rollbacks and key changes, include `confirmProduction: true`. Archiving or restoring a flag with its production switch on also needs confirmation. The client must ask for it explicitly. A missing confirmation returns 409. Keys cannot authenticate management requests.

Each configuration has its own version independent of metadata. For example, send this body to the environment PATCH endpoint for an initial development edit.

```json
{ "version": 1, "enabled": true, "rollout": 12.5, "allowlist": ["early-user"] }
```

Rollout accepts 0 through 100 with at most two decimal places. Other editable fields are onValue, offValue, fallbackValue, blocklist and rules. Each list allows 100 opaque IDs. Rule order matters. A stale version returns 409. Reload the current state before retrying. An edit that retains a legacy percentage with excessive precision returns 409 INVALID_ROLLOUT. Supply a valid percentage in a new edit. History preserves the original value and rejects attempts to activate it again.

History, edits and rollback require one current configuration per flag and environment. A missing configuration returns 404. Multiple matches return 409 `DUPLICATE_CONFIGURATION`. A malformed stored configuration or snapshot can cause a management read or write to return 409 `INVALID_CONFIGURATION`. These conflicts require data repair. Retrying the same write will leave the flag unchanged. Preview uses the caller's fallback for missing, ambiguous or invalid settings.

## Preview a rollout

Send a session-authenticated POST to `/api/manage/projects/{projectId}/flags/{flagId}/environments/{environmentId}/preview` with the same origin, JSON and header requirements as other management requests.

```json
{ "userId": "user-123", "rollout": 12.5, "defaultValue": false }
```

Only userId is required. It must contain a non-whitespace character and be at most 128 UTF-16 code units. Exact case and surrounding spaces are significant. Omit rollout to use the saved setting. A preview cannot enable a disabled flag or override a blocklist. It never changes configuration, versions, audit entries or evaluation counts.

The response contains simulated set to true, flagKey, environment key, configuration version, timestamp, reason, enabled, value and bucket. For switches, lists and percentages, enabled indicates the selected branch. Value is the configured boolean for that branch. A rule returns its literal boolean for both fields. A disabled flag, blocked user or ineligible bucket returns offValue. A blocklist wins over an allowlist. Bucket is an integer from 0 to 9999 for a percentage decision and null otherwise.

A missing or malformed configuration within an authorized active flag yields FALLBACK with the caller's defaultValue or false. Version and bucket are null in that case. Preview validates the saved configuration before applying an override. Invalid requests return 400. Foreign or archived resources return 404. With sampleSize of 100, 1000 or 10000, distribution contains total, enabled and 20 buckets with start, enabled and disabled counts. The simulator uses sample-0 onward with the submitted attributes. The histogram counts only percentage decisions, so a matching rule can leave it empty.

## Targeting

Send an ordered array of up to 50 rules on the configuration PATCH endpoint. Passing an empty array clears targeting. The following example always excludes trial users, even when their country qualifies.

```json
{
  "version": 2,
  "rules": [
    { "attribute": "trial", "operator": "equals", "operand": true, "value": false },
    { "attribute": "country", "operator": "inList", "operand": ["IN", "GB"], "value": true }
  ]
}
```

Use up to 50 flat attributes. Names match `^[A-Za-z][A-Za-z0-9_-]{0,63}$`. Names on Object.prototype and `prototype` are reserved. Values are booleans, finite numbers or strings of at most 256 UTF-16 code units. Matching is case sensitive. Missing, inherited and differently typed attributes never match, including for `notEquals`.

| Operator              | Operand                                 |
| --------------------- | --------------------------------------- |
| equals, notEquals     | Same scalar type as the attribute       |
| contains              | Nonempty substring                      |
| greaterThan, lessThan | Number, strict comparison               |
| inList                | Array of 1–100 scalars of the same type |

## Evaluation API

Use a trusted server with `Authorization: Bearer <environment-key>` and `Content-Type: application/json`. The key fixes project and environment. Send neither scope IDs nor session credentials. The SDK handles this exchange.

```sh
curl -sS "$FLAGSHIP_API_URL/api/v1/evaluate" \
  -H "Authorization: Bearer $FLAGSHIP_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"flagKey":"new-checkout","userId":"mia","attributes":{"plan":"free"},"defaultValue":false}'
```

- `POST /api/v1/evaluate` accepts flagKey and userId. Attributes and defaultValue are optional. The 200 response includes flagKey, environment key, enabled, value, reason, version, timestamp in UTC and bucket. Applications consume **value**. The enabled field can differ for inverted configurations.
- `POST /api/v1/evaluate/all` accepts userId and optional attributes. It returns `{ "flags": [...] }` with the same decision fields for each active definition. An empty project returns an empty array. Projects over 500 active flags receive 422 and should use single evaluation. Consumers should look up results by flagKey.
- Missing, malformed or revoked keys and inactive parent projects yield 401. Scope overrides and invalid context yield 400. No general browser access to bearer credentials is needed. The per-instance limits are 240 requests/minute overall, 180/minute on evaluation and 30/minute on readiness. Limits can return 429.

| Priority | Condition                                                               | Reason and result                                                                    |
| -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Guard    | Unknown or archived single flag, missing, duplicate or invalid settings | FALLBACK, caller default or false. Enabled is false and version and bucket are null. |
| 1        | Switch off                                                              | DISABLED, offValue                                                                   |
| 2        | User blocked                                                            | BLOCKLIST, offValue                                                                  |
| 3        | User allowed                                                            | ALLOWLIST, onValue                                                                   |
| 4        | First matching rule                                                     | TARGETING_RULE, literal true or false                                                |
| 5        | Otherwise                                                               | PERCENTAGE_ROLLOUT, onValue if bucket is below the threshold, else offValue          |

The stored fallbackValue supplies the playground default. Servers should choose their own safe default for missing flags and transport failures. See [the SDK](../packages/sdk/src/index.ts) and [rollout algorithm](ARCHITECTURE.md).

## Dashboard and store

These paths are relative to `/api/manage`. Use the same management session and write protections as for flag changes.

| Method and path                                                 | Request                          | Success                                                                                 |
| --------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------- |
| GET /projects/{projectId}/environments/{environmentId}/overview | None                             | total, enabled, gradual and days with enabled/disabled decision counts over 14 UTC days |
| POST /projects/demo                                             | Empty object                     | 200 with the owner's existing or newly provisioned demo project                         |
| POST /projects/{projectId}/demo                                 | shopper set to mia, theo or june | 200 with context and live flags via the Development SDK                                 |
| POST /projects/{projectId}/demo/connect                         | Empty object                     | 204 after replacing the internal credential                                             |

The bridge key works only for bulk evaluation of the four store flags. Normal rotation returns 409 for it. Use reconnect after revocation or a signing-secret change. A disconnected store returns 409 and a failed upstream evaluation returns 502. Preview requests and fallbacks never increment analytics. A bulk response counts each successful decision once.
