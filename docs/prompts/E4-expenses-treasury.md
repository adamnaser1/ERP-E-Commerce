# Prompt E4: Expenses and treasury (المصاريف والخزينة)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Expenses and treasury (المصاريف والخزينة)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Know where the money is and where it went.

## What to build

- Tables: `money_accounts` (cash drawer, safe, bank, mobile wallet, cheques; opening balance), `money_movements` (append-only: sale receipt, customer payment, supplier payment, expense, transfer, deposit, withdrawal, owner contribution, owner drawing, adjustment), `expense_categories`, `expenses` (date, category, TTC, VAT amount, optional supplier, payment account, attachment, status), `recurring_expenses` (rent, electricity, internet: generate drafts on schedule).
- **Courier cash on delivery:** add `courier_settlements`. When a courier delivers a COD order, the money is a **receivable held by the courier** until remitted. Record fees deducted and the remittance into a money account. Show an "owed by couriers" balance.
- Atomic account-to-account transfers; mobile expense entry with receipt photo; treasury dashboard (balances, cash flow by period, upcoming supplier invoices and recurring costs); simple **profit and loss** (revenue HT - cost of goods - expenses); manual bank reconciliation (CSV statement import can be phase 2); month-close lock.

## Rules specific to this step

- `money_movements` is append-only with one write function; balances are caches reconciled by `reconcile_money`.

## Acceptance criteria

- Every account balance equals the sum of its movements.
- Transfers are atomic; no update or delete on movements.
- P&L matches the sales and margin reports.
- The `accountant` role is read-only.

## Questions to ask me before you start

- How do couriers pay you the cash, and how often? What fees do they take?

