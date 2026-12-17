# Prompt P05: Analytics add-on (feature flag analytics)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Analytics add-on (feature flag analytics)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

The paid analytics dashboard.

## What to build

- Tenant-scoped, MFA-protected SQL functions or materialized views for: revenue over time with previous-period comparison, best and worst sellers, category share, average basket, new vs returning customers, cancellation and return rate, stock alerts and days of stock left, VAT by month, payment-method split, delivery-zone split.
- A dashboard with charts (Recharts), date ranges, filters, CSV/Excel export, mobile friendly, fr/ar/en, RTL charts.
- Gating by `requireFeature('analytics')` **and** a database-level `has_feature` check so the data cannot be read through the API without the flag.
- Performance: indexes, pagination, aggregates refreshed on a schedule; test with realistic data (50k orders).

## Rules specific to this step

- Numbers must equal the fiscal reports to the millime.
- Never expose data from another shop.

## Acceptance criteria

- A shop without the flag gets nothing (UI and API).
- Queries stay fast on the large dataset.
- Reconciliation tests against `tax_report` and `sales_summary` pass.

## Questions to ask me before you start

- Which charts matter most to a boutique owner? (ask 3 owners if you can)

