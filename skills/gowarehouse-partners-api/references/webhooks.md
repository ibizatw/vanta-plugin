# Webhooks and reconciliation

## Available events

Confirm the current list in OpenAPI before generating code. The current v1 events are:

- `order.shipped`
- `order.cancelled`
- `inbound.completed`
- `shipment.shipped`
- `shipment.status_changed`
- `inventory.updated`

An integration can own at most one webhook subscription. Updating `events` replaces the complete subscribed list. The secret is fully returned only when created or regenerated; later reads return a masked value.

## Verify every delivery

Use the exact raw HTTP request body. Do not reserialize parsed JSON.

```text
signed_payload = X-GW-Timestamp + "." + raw_body
expected       = hex(HMAC-SHA256(secret_key, signed_payload))
provided       = value after "sha256=" in X-GW-Signature
```

1. Require `X-GW-Timestamp`, `X-GW-Signature`, `X-GW-Event-Id`, and `X-GW-Delivery-Id`.
2. Reject timestamps more than five minutes from the current time.
3. Compute HMAC over the timestamp, a literal period, and the unmodified raw body.
4. Compare signatures with a constant-time function.
5. Parse JSON only after verification.
6. Deduplicate durably by `X-GW-Event-Id`, which stays stable across delivery retries.

Do not use Delivery ID as the business-event deduplication key.

## Process asynchronously

- Persist or enqueue the verified envelope transactionally with the deduplication decision.
- Return 2xx within 10 seconds.
- Perform downstream API calls and business processing outside the HTTP request.
- Make consumers idempotent and tolerant of out-of-order delivery.
- Do not assume the payload is a delta.

Delivery is at-least-once and unordered. Documented retry delays are approximately 1 minute, 5 minutes, 30 minutes, 2 hours, and 8 hours after the first attempt. Ten consecutive terminal failures automatically deactivate the subscription; re-enable it after fixing the receiver.

## Understand event payloads

- `order.*` carries an Order shape with items.
- `inbound.completed` omits Receipt detail; fetch `GET /inbounds/{id}` when actual receiving batches are required.
- `shipment.*` carries the latest Shipment shape.
- `inventory.updated` is a debounced product-plus-warehouse sellable-level snapshot. Multiple changes coalesce; overwrite the local snapshot instead of adding it as a quantity delta.

## Always reconcile

Webhooks do not cover every intermediate state or resource. Run periodic incremental reads with an overlap window and deduplicate by resource ID plus `updated_at`.

| Need | Primary signal | Recovery path |
|---|---|---|
| Order shipped/canceled | Order webhook | Poll Orders by `updated_at_min` |
| Allocation/processing/partial shipment | Poll Orders | Repeat overlapping poll |
| Carrier progress | Shipment webhook | Poll Shipments |
| Receiving completed | Inbound webhook | Fetch Inbound detail and poll updates |
| Return progress | Poll Return Orders | Repeat overlapping poll |
| Sellable inventory | `inventory.updated` snapshot | Periodic Inventory snapshot |

Store the last successful reconciliation checkpoint separately from the last received webhook.
