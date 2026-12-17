# Prompt E1: Real inventory (المخزون الحقيقي)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Real inventory (المخزون الحقيقي)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Every stock change is a recorded movement. Several locations. Purchase cost and margin per product.

## What to build

- `locations` (warehouse, store, online; one is the **online default** that feeds the website).
- `stock_movements` (append-only): variant, location, `qty_delta`, kind (`initial`, `purchase_receipt`, `sale`, `sale_return`, `cancel_restock`, `adjustment`, `stocktake`, `transfer_in`, `transfer_out`, `loss`), unit cost HT, reference (type, id), reason, actor, created_at.
- `stock_levels` (location x variant) maintained only by `record_stock_movement()`. `product_variants.stock` becomes a cache equal to the sum over locations flagged sellable online, so the storefront keeps working unchanged.
- Variant fields: `barcode` (unique per shop), `avg_cost_millimes`, `last_cost_millimes`, `reorder_level`, `reorder_qty`. Shop setting: allow negative stock (default off). `order_items.cost_millimes` snapshot at sale time.
- Functions: `record_stock_movement` (security definer, locks rows, refuses negative stock unless allowed, updates levels, cache and average cost), `transfer_stock` (atomic pair), stocktake functions (create session, record counts, close: generates adjustment movements for differences), `reconcile_stock`.
- **Refactor:** `place_order` writes `sale` movements from the online default location; `cancel_order` writes `cancel_restock`; admin stock edits become `adjustment` movements with a required reason. Migrate existing stock into a default location with `initial` movements.
- UI: stock page (levels per location, filters, low-stock list, reorder suggestions); movement history per variant; adjustment and transfer dialogs (reason required); **stocktake (الجرد) wizard** for mobile with barcode scan (camera `BarcodeDetector` when available, keyboard scanners always) and a difference report valued at cost; cost and margin columns on products; margin report (product, category, period; low-margin alerts); stock valuation report; barcode label printing page.

## Rules specific to this step

- Only `record_stock_movement()` may change stock. Add a test that greps the migrations/code to prove no other writer exists.
- Keep `quote_order` and `place_order` parity tests green.

## Acceptance criteria

- `reconcile_stock` returns zero after property tests.
- Parallel sales of the last unit never oversell.
- Negative stock is blocked; transfers are atomic; stocktake produces correct adjustments.
- Storefront behavior is unchanged.
- Margin values match hand-computed examples to the millime.

## Questions to ask me before you start

- One location or several? A separate warehouse?
- Do products already have barcodes? Which scanner will you use?

