# Prompt E5: Simple accounting (محاسبة بسيطة)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Simple accounting (محاسبة بسيطة)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Entries generated automatically from business events, and clean exports for the accountant. Never call it "full accounting" until an accountant signs off.

## What to build

- Tables: `accounts` (editable chart of accounts; seed a standard Tunisian chart based on the national accounting standard, `TODO(verify)`), `journals` (sales, purchases, cash, bank, miscellaneous), `fiscal_periods` (open/closed), `journal_entries` + `journal_lines` (append-only, debit and credit in millimes), `accounting_mappings` (business event to accounts, editable by the accountant), `accounting_events` (source type and id, version, posting status).
- Idempotent posting from events: web and POS sales, cancellations and returns, credit notes, customer payments, supplier invoices and payments, expenses, stock adjustments and write-offs, treasury transfers.
- A deferred constraint guarantees **every entry is balanced**. Posted entries are immutable; corrections are reversing entries. Closed periods reject new postings.
- Reports: journals, general ledger, trial balance, **VAT summary (collected vs deductible)**, stock valuation reconciled with the inventory ledger, receivables and payables aging.
- Exports for the accountant (Excel/CSV, and the format their software imports once you ask) and an invite flow for a read-only `accountant` member with MFA.

## Rules specific to this step

- Label everything as assistance for the accountant, not certified bookkeeping.
- Questions about fiscal receipts, cash-register rules and electronic invoicing stay `TODO(verify)`.

## Acceptance criteria

- The trial balance always sums to zero.
- Reports reconcile with `tax_report`, stock valuation, treasury balances and the customer and supplier ledgers to the millime.
- Period lock is enforced; replaying events never duplicates entries.
- A written checklist lets the accountant review mappings, rounding and VAT treatment.
- Final end-to-end test: receive goods, sell on web and POS, refund one sale, close the register, pay the supplier, record an expense; then stock valuation, treasury, VAT summary, trial balance and P&L all agree.

## Questions to ask me before you start

- Which accounting software does your accountant use, and will they review the chart of accounts?

