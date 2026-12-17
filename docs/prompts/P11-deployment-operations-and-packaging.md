# Prompt P11: Deployment, operations and packaging

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Deployment, operations and packaging**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

Run it in production and be able to sell it.

## What to build

- Choose and document hosting after checking current free-tier terms (for example Cloudflare Workers via OpenNext, or Docker on a free VPS with Coolify). Vercel Hobby is non-commercial. Report limits, costs and when upgrades become necessary (Supabase free projects pause when inactive).
- Cloudflare in front: WAF rules, DDoS protection, caching for public pages, bot protection.
- Monitoring and alerts (uptime, errors, slow queries) and logs without personal data.
- Runbooks: restore from backup, rotate keys, suspend a shop, handle a data-subject request, incident response.
- Load test checkout and product pages (k6) and record the capacity of the free setup.
- **Packaging for sales:** base plan vs premium add-ons, a one-page feature list in fr and ar, a demo shop with realistic data, a client onboarding handbook, and a cost sheet of Adam's monthly cost per shop.

## Rules specific to this step

- Do not enable any paid service without asking me.

## Acceptance criteria

- Production deploys from CI.
- A backup restore is rehearsed.
- A stranger can onboard a demo shop by following the handbook.

## Questions to ask me before you start

- Which hosting do you want to try first, and do you own a domain for the platform?
- What prices do you plan for the base plan and add-ons?

