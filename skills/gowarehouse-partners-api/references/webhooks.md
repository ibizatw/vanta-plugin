# Webhooks and reconciliation

## Available events

Confirm the current list in OpenAPI before generating code. The current v1 events are:

- `order.shipped`
- `order.cancelled`
- `inbound.completed`
- `shipment.shipped`
- `shipment.status_changed`
- `inventory.updated`
- `return_receipt.verified`
- `return_order.received`

A delivery hands the event's data to your receiver, so subscribing requires the read scope of each event's resource in addition to `webhooks:write`:

| Events | Required read scope |
|---|---|
| `order.*`, `shipment.*` | `orders:read` |
| `inbound.completed` | `inbounds:read` |
| `inventory.updated` | `inventories:read` |
| `return_receipt.verified`, `return_order.received` | `return_orders:read` |

Creating or updating `events` without it returns 403 `insufficient_scope`, with the missing scopes in `interpolations.scopes`. If a merchant later removes a read scope, the subscription stays in place but the matching events stop being delivered and are not replayed; reconcile with polling (below) after the scope is restored.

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
- `inventory.updated` is a debounced product-plus-warehouse level snapshot, identical in shape and numbers to a row of `GET /inventory_levels`. Multiple changes coalesce; overwrite the local snapshot instead of adding it as a quantity delta.
- `return_receipt.verified` and `return_order.received` both carry a ReturnOrderEvent: the return-order header plus item aggregates, without the per-receipt breakdown. `data.id` is the return order ID in both cases; the receipt event adds `data.return_receipt_id`. Call `GET /return_orders/{id}` when you need the itemized receipt detail.
- Its quantity vocabulary is shared with `Inventory`: `on_hand_quantity` is physical stock including staging, `pickable_quantity` excludes staging, and `available_quantity` is what is sellable. `available_quantity` can be negative; clamp it yourself before publishing to a storefront.

## Always reconcile

Webhooks do not cover every intermediate state or resource. Run periodic incremental reads with an overlap window and deduplicate by resource ID plus `updated_at`.

| Need | Primary signal | Recovery path |
|---|---|---|
| Order shipped/canceled | Order webhook | Poll Orders by `updated_at_min` |
| Allocation/processing/partial shipment | Poll Orders | Repeat overlapping poll |
| Carrier progress | Shipment webhook | Poll Shipments |
| Receiving completed | Inbound webhook | Fetch Inbound detail and poll updates |
| Return progress | `return_receipt.verified` / `return_order.received` | Poll Return Orders by `updated_at_min` |
| Sellable inventory | `inventory.updated` snapshot | Poll `GET /inventory_levels` by `updated_at_min` |

Store the last successful reconciliation checkpoint separately from the last received webhook.

Every v1 list endpoint validates its date and time filters: a malformed `updated_at_min` returns 422 rather than being silently dropped. Treat that 422 as a bug in your own formatting, never as an empty result — and do not advance the checkpoint on it.
