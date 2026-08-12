# Inbound lifecycle

## Separate planned and actual receiving

```text
Inbound
├── InboundItem     expected product, quantity, and optional lot attributes
└── Receipt         one physical receiving batch/session
    └── ReceiptItem actual received quantity and identity
         -> putaway -> Inventory
```

Use Inbound/InboundItem for the advance shipment notice. Use Receipt/ReceiptItem fields returned by detail reads as the actual receiving facts.

## Inbound status

| Status | Meaning |
|---|---|
| `pending` | Expected arrival exists; receiving has not started |
| `receiving` | At least one receiving session is active |
| `received` | Receiving is closed; putaway may still be outstanding |
| `putting_away` | Actual stock is being moved from receiving/staging into storage |
| `done` | Every actual receipt line is fully put away or otherwise accounted for |
| `canceled` | The inbound was canceled before protected work made cancellation invalid |

`received` does not mean inventory is available for allocation. `done` represents completion of the receiving/putaway aggregate, while storage mode can affect how quickly the transition occurs.

Receipt statuses are independently observable as `receiving`, `pending_putaway`, `putting_away`, and `done`. One Inbound can have multiple Receipts.

## Partners API command boundary

- Create a normal receiving Inbound. The `inbound_type` of a Partners-created record is not caller-selectable.
- Update header/items only while the record is editable. Supplying `items` replaces the complete planned item collection where documented.
- Cancel only through the cancel action and handle invalid-state responses.
- Do not generate Partners API calls for scanning, verifying a ReceiptItem, reopening receiving, or putting stock away.
- Use `GET /inbounds/{id}` when actual receipt sessions, quantities, serial numbers, or putaway progress are required. List responses intentionally omit receipt detail.

## Synchronization guidance

- Persist the returned Inbound ID with the source ASN or purchase-order reference.
- Compare planned `quantity` with computed received and putaway quantities; do not overwrite the source plan with a single partial receipt.
- Subscribe to `inbound.completed` for receiving completion. Its payload contains header and planned-item projections but intentionally omits `receipts`; fetch the detail endpoint when actual batches are needed.
- Poll with `updated_at_min` and an overlap window to observe receiving and putaway progress that has no dedicated event.
