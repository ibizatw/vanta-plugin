---
name: gowarehouse-partners-api
description: Build, review, debug, or explain GoWarehouse Partners API v1 integrations, including authentication, scopes, products, orders, inventory, inbounds, shipments, returns, webhooks, errors, pagination, and document lifecycles. Use for ERP, ecommerce, OMS, or other merchant-system integration work in any programming language. Do not use for querying or changing the user's live warehouse data through Vanta.
---

# GoWarehouse Partners API

Help developers build reliable merchant integrations against the public GoWarehouse Partners API. Treat the current public OpenAPI contract as the source of truth for paths, fields, filters, examples, and response shapes.

## Follow the integration workflow

1. Classify the task as explanation, design, implementation, review, debugging, or live execution.
2. Default new integrations to `/api/partners/v1`. Treat `legacy_v1` and `legacy_v2` as compatibility surfaces only; do not recommend them unless the user is maintaining an existing legacy integration.
3. Read [api-contract.md](references/api-contract.md) and [resource-capabilities.md](references/resource-capabilities.md) for implementation or review work.
4. Read only the lifecycle references relevant to the task:
   - Orders, allocation, fulfillment, or shipping: [outbound-lifecycle.md](references/outbound-lifecycle.md)
   - Advance shipment notices, receiving, receipts, or putaway: [inbound-lifecycle.md](references/inbound-lifecycle.md)
   - Customer returns, return receipts, or restocking: [returns-lifecycle.md](references/returns-lifecycle.md)
   - Event delivery or incremental synchronization: [webhooks.md](references/webhooks.md)
   - End-to-end synchronization architecture: [integration-patterns.md](references/integration-patterns.md)
5. Before naming an endpoint, field, enum, filter, or request shape, search the current public specification:

   ```bash
   node <skill-directory>/scripts/search-openapi.mjs "<operation, field, or topic>"
   ```

   Use a focused query such as `createOrder`, `updated_at_min`, `WebhookEventEnvelope`, or `partial_shipped`. Add `--locale zh` when Traditional Chinese descriptions are more useful. The script searches the live contract and falls back to the bundled English snapshot; use `--offline` to force the snapshot. If Node.js is unavailable, search `references/partners-v1.yml` directly instead of installing a runtime solely for this step.
6. Inspect the user's project and reuse its language, HTTP client, configuration, logging, and testing patterns. Do not introduce a new framework merely to call the API.
7. Implement the smallest complete integration path, including error handling, pagination, retry boundaries, and tests. Re-run the OpenAPI search for any uncertain field or enum instead of relying on memory.

## Preserve domain boundaries

- Keep `Order`, `Fulfillment`, and `Shipment` distinct. Creating an Order does not directly ship it.
- Keep `Inbound` planned quantities separate from `Receipt` actual quantities. `received` and `done` have different meanings.
- Keep `ReturnOrder` plans separate from `ReturnReceipt` facts and the later sales-return Inbound. `received` does not mean returned stock is available.
- Treat inventory responses as snapshots. Do not infer a write endpoint or reconstruct available quantity from unrelated fields.
- Keep the two inventory altitudes distinct. `GET /inventories` is per batch; `GET /inventory_levels` is the aggregated (product, warehouse) level and is what `inventory.updated` mirrors.
- Distinguish commands exposed by Partners API from warehouse transitions that can only be observed through reads or webhooks.

## Generate production-ready clients

- Read the bearer token from an environment variable or the project's secret manager. Never embed, print, log, commit, or ask the user to paste a production token into source code.
- Set explicit connect and request timeouts. Parse non-2xx responses before raising a generic transport error.
- Preserve GoWarehouse machine-readable error codes and field errors for callers.
- Follow `Retry-After` for `429`. Retry safe reads with bounded exponential backoff and jitter.
- Do not blindly retry an ambiguous create/update/cancel after a timeout. Reconcile with a stable business identifier or persisted GoWarehouse resource ID first.
- Consume every cursor page required by the workflow; do not assume the first page is complete. For incremental reads, freeze one `updated_at_min` / `updated_at_max` window, keep every request parameter unchanged except the returned `since_id`, and advance the checkpoint only after `has_more` is false.
- For webhooks, verify the signature against the raw body before parsing, reject stale timestamps, deduplicate by event ID, enqueue durable work, and respond quickly.
- Add contract-oriented tests for authentication, validation errors, pagination, rate limits, timeout ambiguity, webhook replay, and out-of-order delivery as applicable.

## Handle live execution safely

- Do not call a live Partners API merely because the user asks for code, explanation, review, or debugging.
- When the user explicitly requests a live call, use an already configured credential and avoid displaying it.
- Start connectivity checks with a minimal read request.
- Before a production write, summarize the exact endpoint, target, and payload and obtain confirmation unless the current request already unambiguously confirms that exact action.
- After a write, read the resource back or otherwise reconcile the result.

## Route adjacent requests correctly

- Use `$vanta` for questions or actions against the user's current GoWarehouse products, stock, orders, inbounds, returns, or operating documentation through the connected Vanta MCP.
- Keep Partners API developer work in this skill even when the prompt mentions warehouse entities.
- Do not use this skill for WCS API, GoWarehouse UI instructions, carrier adapter implementation, or internal Rails development unless the user explicitly asks to compare those surfaces.
