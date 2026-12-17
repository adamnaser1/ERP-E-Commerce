# Prompt E6: Customers and marketing (الحرفاء والتسويق)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Customers and marketing (الحرفاء والتسويق)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Know the customers and bring them back, respecting consent.

## What to build

- Customer profile extensions: tags, preferred language and channel, optional birthday, **marketing consent with date and source (explicit opt-in)**, opt-out handling.
- **Segments:** RFM scoring (recency, frequency, monetary) computed by a scheduled SQL job; labels such as new, loyal, VIP, at risk, dormant; a segment builder using **allowlisted fields and operators only** (never raw SQL or free-form filters).
- **WhatsApp campaigns, phase 1 (free):** build the audience from a segment, generate personalized text and `wa.me` click-to-chat links for the owner to send manually, with a unique promo code per campaign to measure conversions. **Phase 2:** the official WhatsApp Business API with approved templates (verify current pricing and rules first) through the notification outbox, with opt-out, quiet hours and rate limits.
- **Loyalty:** an append-only points ledger. Earn on valid sales only, per-shop rules (points per TND, tiers, expiry), redeem as a discount on the website and at the POS, reverse on cancellation or return, no double earn. Keep `quote_order` and `place_order` identical and add parity tests for the points discount.
- Campaign results dashboard (sent, redeemed, revenue attributed).

## Rules specific to this step

- Nobody without recorded consent is ever included in an audience.
- Opt-out must work everywhere.

## Acceptance criteria

- Points ledger reconciles and reversals are correct.
- The segment builder cannot be abused.
- Parity tests pass.

## Questions to ask me before you start

- Do your clients already collect customers' WhatsApp consent?

