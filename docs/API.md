# HTTP API

Use the same origin as the web app. Development requests under /api on port 5173 proxy to the loopback API on port 5050 by default.

## Available now

| Method and path | Response                                                                     |
| --------------- | ---------------------------------------------------------------------------- |
| GET /api/health | 200 with status ok if the process is responding                              |
| GET /api/ready  | 200 with status ready after a MongoDB ping, or 503 with DATABASE_UNAVAILABLE |

See [OpenAPI](openapi.json) for the current endpoints. Responses use no-store. Errors have an error object with code, message and optional fields. JSON input is limited to 32 KB. Rate limit violations return 429.

```sh
curl -i http://localhost:5173/api/health
curl -i http://localhost:5173/api/ready
```

## Evaluation contract for a later phase

POST /api/v1/evaluate accepts a flagKey, userId, optional scalar attributes and boolean defaultValue. POST /api/v1/evaluate/all accepts a user context for the active flags in one environment. Both require an environment-scoped bearer key from a trusted server. Never ship credentials to a browser. These routes are pending.

A valid configuration is evaluated in this order.

1. A disabled flag returns its off value.
2. A blocked user receives the off value even if also listed as allowed.
3. An explicitly allowed user receives the on value.
4. The first matching targeting rule returns its own boolean.
5. The deterministic percentage threshold selects the on or off value.

If no valid active configuration exists, use the request fallback, defaulting to false. Authentication failures and malformed requests are HTTP errors. A successful single evaluation includes flagKey, enabled, value, reason, environment, version and an ISO timestamp. See [the SDK types](../packages/sdk/src/index.ts).
