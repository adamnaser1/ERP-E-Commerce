# Prompt P04: Notifications and order lifecycle

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Notifications and order lifecycle**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Customers and shop owners are informed automatically.

## What to build

- An **outbox table** for notifications (event, channel, payload, status, attempts, next attempt). Events: order created, confirmed, shipped, delivered, cancelled, payment failed, low stock.
- Channels: email first (Resend or Brevo free tier), then SMS/WhatsApp through a provider whose free or cheap tier in Tunisia you verified. Templates in fr/ar/en with RTL-safe HTML.
- Customer **order tracking** page (order number + phone verification, rate limited) with status and timeline.
- Owner alerts: new order, low stock, failed payment, each switchable per shop.
- A worker/cron that sends the outbox with retries and backoff; failures are visible in the admin.

## Rules specific to this step

- Exactly one notification per event per channel (idempotent).
- Respect consent and opt-outs; skip missing contacts.
- No personal data in logs.

## Acceptance criteria

- Each status change creates exactly one notification per channel.
- Retry and duplicate tests pass.
- Tracking page leaks nothing beyond status and timeline.

## Questions to ask me before you start

- Which email/SMS/WhatsApp provider is acceptable for your first clients' volume?

