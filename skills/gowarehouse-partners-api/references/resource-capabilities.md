# Resource capabilities

Confirm the current endpoint and fields in OpenAPI. Do not extrapolate write capabilities from a readable resource.

| Resource | Read operations | Write operations | Required scope family |
|---|---|---|---|
| Products | List, get | Create, update, delete when allowed | `products:read`, `products:write` |
| Product attribute definitions | List | None | `products:read` |
| Inventories | List, get inventory for a product | None | `inventory:read` |
| Inventory attribute definitions | List | None | `inventory:read` |
| Orders | List, get | Create, update while editable, cancel while cancelable | `orders:read`, `orders:write` |
| Inbounds | List, get with receiving detail | Create, update while editable, cancel while cancelable | `inbounds:read`, `inbounds:write` |
| Shipments | List, get | None | `shipments:read` |
| Return orders | List, get with items and receipts | None | `return_orders:read` |
| Webhooks | List, get | Create, update, delete, regenerate secret, test | `webhooks:manage` |

## Public identifiers

- Use Product `sku` for order and inbound lines.
- Use documented warehouse names, shipping-type codes, sales-channel names, inventory-type codes, supplier names, category names, and brand names for references.
- Member endpoints use the public resource UUID where specified.
- Store IDs returned by create responses. Do not make later code rediscover a record by a non-unique display label.
- Treat a 404 reference-resolution response as "not found within this integration's merchant context," not proof that the record does not exist elsewhere.

## Custom attributes

- Read product attribute definitions before generating or validating Product `custom_attributes`.
- Read inventory attribute definitions before generating inbound/inventory attributes.
- Preserve JSON-native boolean and number types; do not stringify every custom value.
- Required inventory attributes are enforced when stock is actually received, not necessarily when an order or inbound plan is created.
- Treat a submitted custom-attributes object as the endpoint-documented complete value, not an implicit deep merge.

## Read versus command boundaries

- Order creation records demand. Allocation, picking, QC, shipment preparation, and warehouse completion happen outside the Partners API command surface.
- Inbound creation records an expected arrival. Receipt scanning and putaway happen in warehouse workflows.
- Shipment and Return Order resources are currently observational in v1.
- Inventory is observational. Change inventory through the appropriate documented warehouse process, never by inventing a direct quantity update.
- Webhooks notify selected changes but do not replace periodic reconciliation.
