# Prompt P07: Automation and scheduled reports (n8n)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Automation and scheduled reports (n8n)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Reports and routines without manual work.

## What to build

- Self-hosted n8n (Docker). Export workflows as JSON into the repo: weekly and monthly sales + VAT report (Excel) emailed to the owner, low-stock digest, pending-order reminders, daily summary.
- A secure bridge: HMAC-signed webhooks from the app to n8n, and a **service API** with per-shop API keys (hashed in the database, scoped, revocable, rate limited) for n8n to read reports.
- Per-shop settings to enable workflows and choose recipients. AI-written summaries gated by `ai_reports`.
- Documentation to import workflows and rotate keys.

## Rules specific to this step

- No workflow stores secrets in plain text.
- API keys show their value once, then only a hash is kept.

## Acceptance criteria

- A scheduled report arrives on time with correct numbers.
- Revoking a key stops access immediately.
- Rate limits tested.

## Questions to ask me before you start

- Where will n8n run (free VPS, local machine)?

