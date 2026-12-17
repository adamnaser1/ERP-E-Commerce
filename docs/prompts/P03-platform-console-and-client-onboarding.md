# Prompt P03: Platform console and client onboarding

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Platform console and client onboarding**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Adam can sell the product to a new shop in minutes.

## What to build

- A platform area (only `platform_admins`, MFA required) on Adam's own domain: create a shop (slug, name, owner email, default languages), suspend or reactivate, list shops with basic usage.
- **Custom domains:** replace the hardcoded base domain with configuration. Add a DNS verification flow and document TLS for the chosen host (for example Cloudflare for SaaS custom hostnames, or Caddy on-demand TLS if self-hosted). `get_storefront()` must support several domains per shop.
- **Theme editor with live preview** for the shop owner and for Adam: colors with contrast warnings, allowlisted fonts, radius, animation level, 3D toggle, logo and favicon upload (validated types and size), and a helper that derives a palette from the logo's main color.
- Feature-flag UI (`analytics`, `ai_chatbot`, `ai_reports`, ERP flags) with expiry dates, editable only by platform admins. Helper `requireFeature(name)`.
- A **seed template** for new shops: default categories, a sample product, default policy pages.
- An onboarding checklist per shop (tax identity filled, first product, domain verified, payment configured).

## Rules specific to this step

- Shop owners can never change slug, domain or feature flags.
- Every platform action is audited.
- Domain input is validated and normalized; reject IPs, ports and reserved names.

## Acceptance criteria

- A new shop goes live on its own domain in under 15 minutes by following the checklist.
- Isolation tests still pass with several domains per shop.
- Theme changes are validated by the existing zod schema.

## Questions to ask me before you start

- Which hosting and DNS setup will you use for custom domains?
- What should the default seed content be?

