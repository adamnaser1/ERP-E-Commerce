# Prompt E2: Purchasing and suppliers (المشتريات والموردين)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Purchasing and suppliers (المشتريات والموردين)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Buy from suppliers. Receiving goods increases stock by itself. Track what you owe.

## What to build

- Tables: `suppliers` (name, tax id, contacts, payment terms), `variant_suppliers` (preferred supplier, last cost, lead time), `purchase_orders` + lines (draft, sent, partially received, received, cancelled; destination location; expected date), `goods_receipts` + lines (partial receipts allowed; idempotency key), `supplier_invoices` + lines (supplier's invoice number, dates, HT, VAT per line, TTC, due date, status), `supplier_payments` (method, account, date), `supplier_credit_notes` / returns.
- `receive_goods(po, lines, idempotency_key)`: writes `purchase_receipt` movements at the line cost and updates the **weighted average cost** across all locations (handle zero or negative previous quantity).
- Supplier balance = invoices - payments - credit notes, derived and reconciled. A supplier return reduces stock and creates a credit note. Landed costs (transport, customs) can be phase 2.
- UI: supplier directory; PO builder with product search and barcode; receive screen (full or partial, quantity checks); invoice entry with PDF/photo attachment (private bucket); **payables list with aging (0-30, 31-60, 60+ days) and due dates**; payment recording (feeds E4).
- **Reorder suggestions:** low-stock items grouped by preferred supplier, one click to create draft POs. Three-way match flags (PO vs receipt vs invoice).
- VAT deductible captured per purchase line and a report **VAT collected minus VAT deductible** (indicative, `TODO(verify)` with the accountant).

## Rules specific to this step

- Stock changes only through `record_stock_movement()` (from E1).
- Cashiers have no access to purchasing.

## Acceptance criteria

- Receiving the same receipt twice changes nothing; partial receipts work.
- Average-cost tests are exact to the millime.
- Supplier balances reconcile with the ledger.
- Attachments are private.

## Questions to ask me before you start

- How do you currently order from suppliers (phone, WhatsApp)? Do you buy from abroad (foreign currency)?

