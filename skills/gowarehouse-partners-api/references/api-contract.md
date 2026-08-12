# Partners API v1 contract

Use the public OpenAPI specification for endpoint-specific details. This reference records the cross-endpoint behavior that client code must preserve.

## Endpoints and authentication

- Production base URL: `https://app.gowarehouse.ai/api/partners/v1`
- Interactive documentation: `https://app.gowarehouse.ai/partners/docs/en` and `/zh`
- OpenAPI: `https://app.gowarehouse.ai/openapi/en/partners_v1.yml` and `/zh/partners_v1.yml`
- Send `Authorization: Bearer <token>` on every request.
- A token belongs to one integration, one merchant, one API version, and an explicit set of scopes.
- An integration may also enforce an IP allowlist. A token cannot select another merchant through request input.

Never expose the token in source code, command output, exception messages, telemetry, or application logs.

## Request conventions

- Send flat JSON bodies. Do not wrap them in `{ "order": ... }`, `{ "product": ... }`, or another resource key.
- Send integer quantities as JSON numbers.
- Treat money as decimal text. Output money is a fixed two-decimal string; do not pass it through binary floating point.
- Send dates as `YYYY-MM-DD` and datetimes as ISO 8601 UTC.
- Resolve related records with the documented public name, code, SKU, or UUID. Do not invent internal foreign-key fields.
- For multi-value query filters, send comma-separated values where documented.

PATCH semantics on endpoints that implement the v1 normalization contract:

| Input | Meaning |
|---|---|
| Key omitted | Leave unchanged |
| `null` | Leave unchanged |
| `""` | Explicitly clear a nullable string or relationship |
| `false` | Set false |
| `items` present | Replace the endpoint's complete item collection where documented |

Always confirm endpoint-specific behavior in OpenAPI before generating an update payload.

## Response and error conventions

Success and failure responses use a common envelope. Treat `message` as a machine-readable code, not user-facing prose.

Common failures include:

| HTTP | Typical meaning |
|---|---|
| 401 | Missing/invalid token or inactive integration |
| 403 | Missing scope, blocked source IP, API-version mismatch, or forbidden state |
| 404 | Resource or human-readable reference not found within the integration's merchant |
| 409 | Resource conflict, currently used by the one-webhook-per-integration rule |
| 422 | Validation or invalid business transition; inspect `message`, `interpolations`, and `errors` |
| 429 | Rate limited; honor `Retry-After` |

Do not discard field-level `errors`. Preserve their machine-readable `message` and `interpolations` for the caller.

## Pagination and incremental reads

- List endpoints generally accept `page_size` from 1 to 200 and `since_id` as an opaque cursor.
- Read `since_id` and `has_more` from each response.
- Do not parse, increment, compare, or synthesize a cursor.
- Keep the same filters for every page in one traversal.
- For incremental synchronization, use documented `updated_at_min` or other date filters, overlap the checkpoint window, and deduplicate by resource ID plus `updated_at`.
- Sparse `fields` applies only to top-level keys; requesting `items.id` retains the whole top-level `items` object.

## Rate limits and retries

The documented limits are 180 requests per minute and a 10-request-per-second burst limit per integration token. Treat headers and current OpenAPI as authoritative if they change.

- Retry `GET` after transient transport errors and `429` with a cap, jitter, and cancellation support.
- Follow `Retry-After` instead of choosing a shorter delay.
- Do not automatically retry a timed-out write unless the client can first determine whether it committed.
- Persist the GoWarehouse ID returned by a successful create and keep the caller's stable business identifier for reconciliation.

## Client review checklist

- Base URL and API version are configurable without allowing arbitrary untrusted hosts.
- Token is injected securely and redacted from logs.
- JSON encoding preserves decimals, booleans, dates, and PATCH clearing semantics.
- Non-2xx responses retain HTTP status, error code, interpolations, and field errors.
- Pagination consumes all required pages.
- Retry policy distinguishes reads, rate limiting, and ambiguous writes.
- Logs include request/correlation metadata but exclude tokens and unnecessary personal data.
- Tests cover 401, 403, 404, 422, 429, timeout, and pagination behavior relevant to the integration.
