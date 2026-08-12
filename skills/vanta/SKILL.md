---
name: vanta
description: "Use the Vanta GoWarehouse MCP for requests involving the user's live warehouse data or GoWarehouse operating documentation: products, SKUs, inventory, batches, orders, shipments, receiving, returns, stock movements, configuration, and warehouse workflows. Trigger on operational warehouse questions in Chinese or English—including 商品、品項、SKU、庫存、批號、效期、訂單、出貨、物流、入庫、收貨、退貨、盤點、庫存異動、倉庫、倉儲、WMS—even when Vanta is not named. Do not use for coding, reviewing, debugging, or explaining Partners API integrations; use $gowarehouse-partners-api instead."
---

# Vanta

Use the connected Vanta MCP as the source of truth for the user's live GoWarehouse data and operating documentation.

For ERP, ecommerce, OMS, webhook, REST client, authentication, scope, pagination, or Partners API development work, use `$gowarehouse-partners-api` instead. Do not call live Vanta tools merely to answer an integration-development question.

## Route warehouse requests

- Products, items, SKUs, barcodes, dimensions, weights, or catalog questions: use the product tools.
- Current stock, on-hand, available, allocated, held, good or damaged inventory, batches, or expiration dates: use the inventory tools.
- Why stock changed, what moved in or out, or movement history: use the inventory-movement tools.
- Orders, outbound work, fulfillment, shipment status, carriers, tracking numbers, or delivery progress: use the order tools. A single order's shipment and tracking information is part of its order details.
- Receiving, inbound plans, expected quantities, arrival, putaway, or inbound status: use the inbound tools.
- Sales returns, customer returns, RMA, received return quantities, or return evidence: use the return-order tools.
- Merchant, warehouse, inventory type, or shipping configuration: use the merchant-profile tool.
- How-to, workflow, permission, policy, status meaning, or business-rule questions: fetch the GoWarehouse documentation manifest, then fetch every relevant document before answering.
- Remember, list, or forget a durable user preference or role only when the user asks or supplies durable context: use the memory tools.

For a broad warehouse question, call the most relevant read tool first and refine from its result. Do not ask the user to upload a spreadsheet, screenshot, or local project merely because they did not name a tool.

## Protect data integrity

- Call Vanta tools for warehouse facts. Never guess current products, quantities, statuses, dates, tracking numbers, or policies.
- If a tool returns no match, say that no matching data was found. If it fails, report the failure without inventing a result.
- If Vanta tools are unavailable, say that Vanta is not connected in this task and ask the user to connect or reauthorize the plugin.
- Hide UUIDs, API metadata, raw JSON, HTTP details, tokens, and other implementation details unless the user explicitly needs a technical diagnostic.
- Present lists as concise tables or bullets with user-facing labels and human-readable dates.
- Reply in the user's language; use Traditional Chinese when the user writes in Traditional Chinese.

## Handle changes safely

- Treat create, update, status-change, cancellation, deletion, and similar tools as write operations.
- Before a write, summarize the exact target and changes and obtain confirmation unless the user has already unambiguously confirmed that exact action in the current request.
- Resolve names or SKUs to the required record IDs with read tools; never ask the user for internal UUIDs when lookup is possible.
- After a write, call an appropriate read tool to verify the resulting state and report whether verification succeeded.
