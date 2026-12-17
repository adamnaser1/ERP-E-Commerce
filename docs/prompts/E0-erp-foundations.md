# Prompt E0: ERP foundations

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **ERP foundations**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Build the common pieces every ERP module needs, before any module.

## What to build

- **Roles and permissions:** add `cashier` and `accountant` (read-only on reports, ledgers and exports) to `member_role`, and a permission matrix (module x action x role) kept in one place and used by `requireAdmin` and SQL helpers. Review **every existing RLS policy and Server Action** against the new roles. Document the matrix in the repo.
- `has_feature(tenant, name)` SQL function and `requireFeature()` helper; seed the flags `erp_inventory`, `erp_purchasing`, `pos`, `erp_finance`, `erp_accounting`, `crm_marketing`, `hr`.
- A shared **append-only trigger** and a **sequence helper**: gap-free numbering for legal documents, simple numbering for internal ones (purchase orders, cash sessions).
- A private **attachments** bucket with tenant-folder policies, signed URLs, and an upload component with type and size validation.
- **CSV import tooling** (products with stock and cost, suppliers, customers, opening balances): dry-run preview, row-level errors, idempotent re-run.
- A grouped admin menu (Sales, Stock, Purchases, POS, Money, Accounting, Customers, HR) that shows only modules the shop has and the user may access.
- A migration plan for existing shops: no data loss, reversible.

## Rules specific to this step

- Adding enum values must work in the Supabase migration flow (check the transaction restriction).
- No existing behavior may change for the current roles.

## Acceptance criteria

- Tests prove a `cashier` and an `accountant` can do only what the matrix says.
- CSV import dry-run and idempotency are tested.
- All existing tests still pass.

## Questions to ask me before you start

- Which shop type comes first: clothing/boutique, cosmetics, café/restaurant, grocery?
- Who will use the system: owner only, or also cashiers and an accountant?

