# Prompt P02: Security hardening

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Security hardening**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Reach a solid security baseline before any real client.

## What to build

- Strict **Content-Security-Policy with a per-request nonce** in `proxy.ts` (only what the app needs: the shop's Supabase URL, the payment provider, fonts). No `unsafe-inline` for scripts. Keep the existing security headers.
- **Cloudflare Turnstile** (free) on admin login, checkout and promo checks, verified server-side.
- **Rate limiting** per IP and per tenant on login, checkout, quote, promo and webhook endpoints (DB-backed sliding window function or a free Redis tier). Generic error messages.
- Server Actions: configure allowed origins for custom domains. Admin session timeout. Verify cookie flags.
- Supabase checklist (document and apply): sign-ups off, leaked-password protection, MFA, JWT expiry, redirect URLs, no public buckets except product images, storage policies reviewed.
- Dependency hygiene: `npm audit`, Dependabot, secret scanning.
- An automated **tenant-isolation test suite**: two shops, a user in each, try every table and function across tenants. It must run in CI.
- Backups: automated daily dumps to free object storage and a tested restore. Error monitoring (Sentry free) with personal data scrubbing.

## Rules specific to this step

- Do not weaken any existing check to make the CSP pass; fix the page instead.
- Rate-limit keys must not allow one shop to block another.

## Acceptance criteria

- CSP reports no violations on every page (storefront, admin, checkout).
- Turnstile and rate limits stop scripted abuse in a test.
- The isolation suite passes, and fails when a tenant check is deliberately broken.
- A written checklist (OWASP ASVS level 2 subset) is in the repo, each item done or open.

## Questions to ask me before you start

- Do you already use Cloudflare for DNS?
- Which free services are acceptable for rate limiting and error monitoring?

