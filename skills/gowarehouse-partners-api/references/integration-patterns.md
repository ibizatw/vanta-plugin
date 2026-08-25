# Integration patterns

## Product-master synchronization

1. Read product attribute definitions.
2. Map the source SKU to the GoWarehouse Product ID and persist the mapping.
3. Create or update with documented scalar types and complete custom-attribute semantics.
4. Treat SKU conflicts as reconciliation errors, not automatic permission to overwrite an unrelated product.
5. Read the Product back and store its current `updated_at`.

## Order ingestion

1. Validate SKUs and public reference values before accepting the source order for dispatch.
2. Persist a local pending submission with the source order ID and stable GoWarehouse `name`.
3. Submit the flat Order payload.
4. Interpret unknown SKUs by policy: the default `auto_create` policy accepts the Order but leaves the affected item unresolved (`product_id: null`); `strict` rejects it with `422 sku_not_found_strict`.
5. On success, persist the returned GoWarehouse ID and confirm every item has a `product_id` before acknowledging the source event for dispatch.
6. On timeout or lost response, reconcile before retrying the create.
7. Track Order and Shipment separately; consume webhooks and run an overlapping incremental poll.

Do not acknowledge an ambiguous write as either success or failure until reconciliation completes.

## Inbound/ASN ingestion

1. Resolve warehouse, supplier, SKU, inventory type, and required attributes.
2. Create the planned Inbound and persist its ID with the ASN.
3. Stop replacing items once the Inbound is no longer editable.
4. Observe actual receipts through the Inbound detail response.
5. Treat receiving and putaway as separate milestones.

## Inventory replication

- Model GoWarehouse as the source for warehouse availability.
- Store snapshots by Product and Warehouse, including the source timestamp.
- Seed the initial full sync from `GET /inventory_levels`, then take deltas from `inventory.updated`. The two share one shape and one calculation, so the same apply path handles both.
- Apply `inventory.updated` by overwrite, never by addition.
- Reconcile by polling `GET /inventory_levels` with `updated_at_min`. That filter selects which groups come back; each one still carries its complete current level, so overwrite stays correct.
- Expect a depleted (product, warehouse) pair to come back with zero quantities rather than disappear. That is how a drop to zero reaches you.
- Keep on-hand, pickable, available, allocated, and held meanings distinct. `on_hand_quantity` includes staging stock that is physically in the building but not yet pickable.

## Incremental polling loop

1. Load the last committed checkpoint.
2. Subtract a small overlap interval to derive `updated_at_min`, then capture a fixed `updated_at_max` before the first request.
3. Build the first request with that fixed time window and the workflow's stable filters, without `since_id`. Send ISO 8601 values; a malformed one returns 422 instead of being silently ignored, so never read that response as "no changes".
4. Upsert each page idempotently by GoWarehouse ID, accepting newer `updated_at` values.
5. While `has_more` is true, require a non-empty response `since_id` and request the next page with every parameter unchanged except that cursor.
6. Advance the checkpoint to the fixed `updated_at_max` only after the final page commits successfully.
7. On failure, keep the old checkpoint and retry the same window or restart it without a cursor. Start the next window without reusing the completed window's `since_id`.

Do not let `updated_at` filters move while traversing pages. A moving upper bound changes the result set underneath the ID cursor and can cause missed or duplicate records. Use a periodic full reconciliation when the integration requires recovery from best-effort webhook or projection-timestamp failures.

## Test matrix

- Valid and missing bearer token.
- Missing scope and IP restriction.
- Order unknown SKU under both `auto_create` and `strict`; Inbound unknown SKU/reference and cross-merchant invisibility represented as 404.
- Field-level validation errors.
- PATCH omitted/null/empty-string/false behavior.
- Multi-page traversal with a fixed time window, unchanged filters, cursor reset for the next window, and no checkpoint advancement after a failed page.
- 429 with `Retry-After`.
- Read retry and ambiguous write timeout.
- Webhook valid/invalid signature, stale timestamp, replay, duplicate event, and out-of-order event.
- Lifecycle cases: partial allocation, partial shipment, received-not-put-away, return correction, and shipment delivery after Order shipment.
