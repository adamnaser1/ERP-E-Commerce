# Prompt P06: AI assistant add-on (feature flag ai_chatbot)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **AI assistant add-on (feature flag ai_chatbot)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

A chat in the admin that answers questions and performs actions safely.

## What to build

- Chat UI in the admin (streaming, fr/ar/en, history per user with RLS).
- An **LLM provider abstraction** (Gemini or Groq free tiers, an open model, or Anthropic if the shop pays) with per-shop usage metering and monthly limits.
- **Tools are thin wrappers over the existing validated server actions and SQL functions**, run with the admin's own session (RLS and roles apply): search products, create or edit a draft product, change a price or stock, create a promo, list low stock, summarize sales, explain a report, prepare an export.
- **Every write needs a human confirmation card** showing the exact before/after and a Confirm button. Only then it runs. Audit entries use `actor_type = 'ai'` and record who confirmed.
- **Prompt-injection defenses:** database text (product names, customer notes) is untrusted data, never instructions; tool allowlist per role; no deletion, team or payment-settings tools; maximum tool calls per message; the shop id comes from the session only.
- An evaluation set of at least 40 scripted conversations, including attacks hidden in product descriptions, run in CI.

## Rules specific to this step

- The assistant can never read or change another shop's data under any prompt.
- Unconfirmed actions never execute.

## Acceptance criteria

- Attack tests all fail safely.
- Usage limits work.
- Audit shows the AI actor and the confirming user.

## Questions to ask me before you start

- Which model provider and budget per shop per month?

