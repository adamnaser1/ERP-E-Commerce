# Prompt P09: Compliance (fiscal and personal data)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Compliance (fiscal and personal data)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Be safe to sell to real businesses. Verify, do not assume.

## What to build

- Prepare questions and a review pack for an accountant: VAT rates and rounding, stamp duty, mandatory invoice mentions, credit-note rules, cancellations across periods, any national electronic-invoicing requirement. Change code only after written confirmation.
- Personal-data compliance (Tunisian data-protection law and its authority): privacy policy and terms per shop (editable fr/ar/en templates), cookie consent, customer data export and erasure workflow (keeping invoices as the law requires), retention policy, a data-processing agreement template between Adam and each client.
- A legal-pages editor and footer links; order confirmation and emails include the required seller information.

## Rules specific to this step

- Mark every legal or fiscal assumption `TODO(verify)` and cite the official source.
- Erasure must never delete issued invoices.

## Acceptance criteria

- A checklist signed off in writing by the accountant.
- Data export and erasure tested.
- Legal pages appear on every shop.

## Questions to ask me before you start

- Who is your accountant and your lawyer for review?

