# Prompt P01: Online payments (Konnect first)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Online payments (Konnect first)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Customers can pay online. Cash on delivery stays available.

## What to build

- A payment-provider **adapter interface** (`init`, `verify`, `parseWebhook`, `refundNote`). Implement **Konnect** first, then Flouci and Paymee. Read each provider's current official docs and sandbox before coding; list the exact endpoints, signature scheme and fees in your report.
- Table `tenant_payment_providers` (provider, enabled, encrypted credentials, mode sandbox/live). Encrypt with Supabase Vault or AES-GCM with a key from env. Owner-only settings screen to enter keys, switch sandbox/live and run a test payment. Keys are never sent back to the browser.
- Checkout: enable online methods in `checkoutSchema`. Flow: create the order (`place_order` already sets `payment_status = pending`), initialize the payment, redirect to the provider, return to a status page that polls the order.
- Webhook route handler: verify signature, fetch the payment status from the provider API, update `payments` (unique `(provider, provider_ref)`) and the order's `payment_status` idempotently, write an audit entry.
- **Expiry:** unpaid online orders expire after N minutes (a shop setting). A scheduled job (pg_cron, Supabase scheduled function, or a secret-protected cron route) cancels them and releases stock.
- Admin: payment details on the order page, manual "mark as paid" (bank transfer) with reason and audit, refund note.

## Rules specific to this step

- Never trust the browser redirect as proof of payment.
- Credentials never appear in responses, logs, error messages or the client bundle.
- The shop for a webhook is resolved from the stored payment record, not from the request.

## Acceptance criteria

- Sandbox payments succeed and fail correctly.
- Replaying a webhook changes nothing; a forged webhook is rejected.
- An abandoned payment releases the stock.
- Double-clicking pay creates one order.
- SQL tests and an e2e flow are added.

## Questions to ask me before you start

- Which providers will your first clients really use, and do you have sandbox accounts?
- How many minutes should an unpaid online order be held?

