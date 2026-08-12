# Outbound lifecycle

## Model the three layers

```text
Order / OrderItem                 customer demand and aggregate status
└── Fulfillment / FulfillmentItem warehouse allocation, picking, QC, completion
    └── Shipment                  carrier label, tracking, and delivery status
```

A Fulfillment can combine or split demand, and a Shipment can cover more than one Order. Never assume one Order equals one Fulfillment equals one Shipment.

## Order status

| Status | Integration meaning |
|---|---|
| `awaiting_payment` | Demand exists but payment confirmation still controls progression |
| `pending` | Waiting for a stable allocation result or unresolved product handling |
| `allocated` | All required demand is allocated |
| `partial_allocated` | Some executable demand is allocated while another part is not |
| `out_of_stock` | No currently executable complete allocation |
| `processing` | At least one fulfillment is in warehouse execution |
| `partial_shipped` | Some fulfillment demand shipped while active demand remains |
| `shipped` | All surviving fulfillment demand is shipped or canceled |
| `canceled` | Demand was canceled, subject to domain guards |
| `draft` | Draft demand that has not entered normal processing |

Order status is a projection of one or more Fulfillments. It is useful as a summary but is not a commandable warehouse state machine. Do not infer that every line or parcel shares the aggregate status.

## Shipment status

Shipment delivery status is separate from fulfillment completion:

```text
waiting -> shipped -> in_transit -> arrived_at_hub / arrived_at_destination
        -> received
        -> returned / returned_to_sender / problem
```

`print_error` represents a label/printing failure. Carrier callbacks may advance Shipment after Order is already `shipped`; they must not be treated as an Order rollback.

## Partners API command boundary

- Create an Order with stable `name`, recipient fields, documented references, and `items` using product SKUs.
- Update only while the API reports the Order editable. When `items` is supplied, follow its documented replacement semantics.
- Cancel only through the cancel action and handle state rejection explicitly.
- Observe warehouse progression through Order reads, Shipment reads, and webhooks. Do not invent endpoints for allocation, picking, label generation, or shipping.

## Synchronization guidance

- Persist the returned Order ID next to the source-system order ID.
- After an ambiguous create timeout, search/reconcile before retrying. The API does not document a general idempotency-key header.
- Subscribe to `order.shipped` and `order.cancelled` for terminal demand changes.
- Subscribe to `shipment.shipped` and `shipment.status_changed` for logistics changes.
- Poll Orders using `updated_at_min` with an overlap window to recover missing events and intermediate states such as `partial_allocated` or `processing`.
- Reconcile shipped quantities at item level; `partial_shipped` is not enough to determine which quantity shipped.
