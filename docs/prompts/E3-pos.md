# Prompt E3: Point of sale (نقطة البيع)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Point of sale (نقطة البيع)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Sell in the shop from the same stock as the website, with cash sessions and customer credit.

## What to build

- Tables: `registers` (linked to a location), `cash_sessions` (opened by, opening float, closed by, expected cash, counted cash, difference, status, note), sales reuse `orders` with a `channel` column (`web`, `pos`) and `register_id`, split payments (extend `payments` or add `order_payments`: cash, card, bank transfer, credit; amount; cash session), `customer_ledger_entries` (append-only: credit sale, payment received, adjustment, write-off; credit limit; derived balance), sequential receipt numbers.
- Functions: `create_pos_sale` (security definer; idempotency key from the device; prices read from the database; price override and discounts only within role limits and with a reason; stock movements from the register's location; credit sales need a customer and respect the credit limit), `refund_pos_sale` (references the original sale, optional restock, manager approval above a threshold), `open_cash_session`, `cash_in_out` (paid-outs with reason), `close_cash_session` (locks the session), `receive_customer_payment`.
- UI (the most important part): touch-first and keyboard-friendly; fast product search; barcode scan; quick keys; quantity and discount shortcuts; hold and resume tickets; customer lookup; split payment screen; change due.
- **Open/close register with count by denomination** (configurable list for the Tunisian dinar, `TODO(verify)` the denominations), expected vs counted vs difference, manager approval above a threshold, and a printable **Z report** (totals by payment method and VAT rate, sales count, refunds, discounts, paid-outs).
- 80 mm receipt layout through the browser print dialog (ESC/POS later). Receipt shows shop identity, VAT breakdown and number.
- Customer credit screen: balances, aging, receive a partial payment, send a reminder through the notification outbox.
- Online-only in v1 with clear offline messages. Design the sale payload so an offline queue can be added later using the idempotency keys.

## Rules specific to this step

- POS and web must share one stock through `record_stock_movement()`. Test a parallel web order and POS sale on the last unit.
- Fiscal receipt and cash-register legal rules are `TODO(verify)`: list the questions for the accountant.
- Session requires MFA; use a manager PIN only for sensitive operations (refund, large discount), never to replace MFA.

## Acceptance criteria

- Selling the last unit on POS makes the website show sold out, and a parallel web order cannot oversell.
- Cash session arithmetic is exact in tests; customer balances reconcile.
- Double submission creates one sale.
- Discount and refund limits are enforced per role.
- Z report totals equal the sum of the orders.
- B2B invoices can still be issued with the existing `issue_invoice`.

## Questions to ask me before you start

- Which devices at the counter (phone, tablet, PC)? Which thermal printer?
- Do you sell on credit (آجل) today? What limits?

