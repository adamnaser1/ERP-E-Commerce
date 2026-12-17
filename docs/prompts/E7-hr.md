# Prompt E7: Human resources (last)

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded (sections 3 and 4 apply).

---

Read `AGENTS.md` and the current code first. Then work on **Human resources (last)**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests (including property tests and the `reconcile_*` functions), then finish with the report format from `AGENTS.md`.

## Goal

Attendance and advances, with payroll only as an estimate.

## What to build

- Employees (optionally linked to a user), contract basics, shifts and schedules.
- **Attendance** by clock in/out with a PIN on the POS device (corrections audited), leave requests and approvals.
- **Advances (السلفات):** an append-only ledger with repayment plans and automatic deduction suggestions.
- Sales commission for staff from POS data.
- A **payroll estimate sheet only** (base, overtime, advances, commissions). Do **not** compute legal payslips, social-security contributions or income tax until an accountant or lawyer validated the rules in writing.
- HR data is sensitive: visible only to the owner (and an optional `hr` permission), every read of salary data is logged, retention policy documented.

## Rules specific to this step

- Staff must never see other staff's pay.

## Acceptance criteria

- Advances ledger reconciles.
- Attendance edits are audited.
- Exports are limited to the owner.
- A privacy review is done.

## Questions to ask me before you start

- Which HR tasks hurt you most today: attendance, advances, schedules?

