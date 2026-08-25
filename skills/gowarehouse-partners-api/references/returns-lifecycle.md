# Returns lifecycle

## Separate the plan, physical receipt, and restock

```text
ReturnOrder / ReturnOrderItem       expected customer return
└── ReturnReceipt / ReceiptItem     one physical return receiving session
     -> sales_return Inbound
          -> putaway -> Inventory
```

One Return Order can have multiple Return Receipts. Planned quantities and actual quantities are distinct.

## Return Order status

| Status | Meaning |
|---|---|
| `pending` | No durable receiving progress |
| `partial_received` | At least one receipt has in-progress or verified actual quantities |
| `received` | Return receiving was finalized; stock is not necessarily restocked |
| `done` | Active receipt results were converted into Inbound processing |
| `canceled` | The return plan was canceled under domain guards |

Return Receipt progress may include `in_progress`, `verified`, and `done`. An in-progress quantity is provisional and may move up or down. A verified receipt reopened for correction can temporarily disappear from the returned aggregation, lowering `received_quantity`.

Do not trigger a refund or financial settlement solely because a Return Order is `partial_received`. Prefer verified/done receipt facts and the merchant's explicit policy.

## Partners API boundary

- Return Orders are read-only in v1: list and get details.
- Do not generate create, update, cancel, verify, convert, or restock calls for Return Orders unless a future OpenAPI version explicitly adds them.
- Use detail responses to inspect planned items, actual receipts, received aggregation, and associated inbound progression.
- Treat `received` as receiving completion, not inventory availability. Confirm conversion/Inbound state before treating returned goods as restocked.

## Synchronization guidance

- Subscribe to `return_receipt.verified` and `return_order.received` for progress signals. Both deliver a ReturnOrderEvent: return-order header plus item aggregates, with `data.id` set to the return order ID. The receipt event adds `data.return_receipt_id`; fetch `GET /return_orders/{id}` for the itemized receipt breakdown.
- Still poll Return Orders with `updated_at_min`, an overlap window, and ID/`updated_at` deduplication. The two events do not cover every intermediate state.
- Expect aggregate quantities to be corrected backward as well as forward.
- Preserve unexpected/unmatched actual return items instead of forcing them onto planned lines by SKU alone.
