# Prompt P10: Testing and CI/CD

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Testing and CI/CD**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Make every future change safe. Start early; this prompt consolidates it.

## What to build

- Unit and property tests for money, VAT rounding and quote vs place_order parity.
- SQL tests for every function and policy (see `AGENTS.md` rule 14) run in CI against a Postgres service.
- **Playwright e2e** (fr and ar, mobile and desktop): storefront browse, cart, COD checkout, online payment sandbox; admin login with 2FA, product CRUD, cancel with credit note, report export. Accessibility checks with axe.
- GitHub Actions: typecheck, lint, build, unit, SQL, e2e, dependency audit. Branch protection. Preview deployments where free.
- Separate staging and production Supabase projects; migrations through the Supabase CLI with a documented rollback plan.

## Rules specific to this step

- Tests must not use production data or real payment credentials.

## Acceptance criteria

- CI is green on a clean clone.
- A deliberately broken tenant check makes the isolation suite fail.

## Questions to ask me before you start

- Which CI minutes and services are free for you?

