# Security checklist — OWASP ASVS Level 2 subset
# Updated: 2026-11-22  Responsible: Adam N.
# Status legend: ✅ Done  ⚠️ Partial  🔲 TODO  ❌ Won't do (with reason)

## V1 — Architecture, Design and Threat Modelling

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1.1 | Application documented and all components identified | ⚠️ | AGENTS.md describes stack; full threat model TODO |
| 1.2 | Multi-tenant isolation enforced at DB level (RLS) | ✅ | Every table has `tenant_id` + RLS; `is_member()` guards |
| 1.3 | Secrets in environment variables only | ✅ | `.env.local` / host secret store; never in code or logs |
| 1.4 | Dependency inventory maintained | ⚠️ | `npm audit` added to build; Dependabot TODO |

## V2 — Authentication

| # | Item | Status | Notes |
|---|------|--------|-------|
| 2.1 | Passwords ≥ 8 chars enforced | ✅ | Zod + Supabase policy |
| 2.2 | TOTP MFA available and enforced for admins (aal2) | ✅ | `requireAdmin()` checks `aal === "aal2"` |
| 2.3 | Brute-force protection on login | ✅ | Rate limit: 10 attempts / 10 min / IP (migration 006) |
| 2.4 | CAPTCHA on login | ✅ | Cloudflare Turnstile (bypassed in dev; set env vars for prod) |
| 2.5 | Generic error messages on auth failure | ✅ | Same message for unknown email / wrong password |
| 2.6 | Leaked-password check | 🔲 | Enable in Supabase Auth → Security → leaked password protection |
| 2.7 | Sign-ups disabled for admin portal | 🔲 | Disable sign-ups in Supabase Auth settings; invite-only via admin |
| 2.8 | JWT expiry ≤ 1 hour | 🔲 | Set in Supabase Auth → JWT expiry (default 3600s — verify it's set) |
| 2.9 | Redirect URL whitelist | 🔲 | Add production domain to Supabase Auth → URL Configuration |
| 2.10 | Session timeout (admin idle) | ⚠️ | Supabase JWT expiry handles it; explicit idle timeout TODO |

## V3 — Session Management

| # | Item | Status | Notes |
|---|------|--------|-------|
| 3.1 | Session cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in prod | ✅ | Supabase SSR sets these automatically |
| 3.2 | Session invalidated on sign-out | ✅ | `supabase.auth.signOut()` |
| 3.3 | No sensitive data in URL query strings | ✅ | No tokens/keys in URLs |

## V4 — Access Control

| # | Item | Status | Notes |
|---|------|--------|-------|
| 4.1 | Every admin page and Server Action calls `requireAdmin()` | ✅ | Enforced by convention; audit TODO |
| 4.2 | Tenant ID comes from server-side domain resolution only | ✅ | `getTenant()` reads host header; never from request body |
| 4.3 | Service-role client only used server-side with explicit `tenant_id` filter | ✅ | `createAdminClient()` imported in server files only |
| 4.4 | RLS policies on all business tables | ✅ | Migrations 001–005; MFA required for writes |
| 4.5 | No table with RLS disabled (except rate_limit_buckets, service_role only) | ✅ | `rate_limit_buckets` has RLS enabled with no policies = deny all |

## V5 — Validation, Sanitisation, Encoding

| # | Item | Status | Notes |
|---|------|--------|-------|
| 5.1 | All inputs validated with Zod (limits, enums, UUIDs) | ✅ | `checkoutSchema`, `loginSchema`, product/category schemas |
| 5.2 | Prices/stock/VAT computed server-side only | ✅ | `place_order` / `quote_order` SQL functions |
| 5.3 | No `eval` or dynamic code execution | ✅ | ESLint `no-eval` on |
| 5.4 | Parameterised queries only (no SQL concatenation) | ✅ | Supabase query builder; SQL functions use `$1`-style params |

## V7 — Error Handling and Logging

| # | Item | Status | Notes |
|---|------|--------|-------|
| 7.1 | Error responses don't expose stack traces | ✅ | Generic messages returned; details logged server-side only |
| 7.2 | No secrets/PII in logs | ✅ | `console.error` never receives payment keys or passwords |
| 7.3 | Audit log for sensitive admin actions | ✅ | `logAudit()` called in all order/payment/product mutations |
| 7.4 | Error monitoring (Sentry) | 🔲 | TODO in P11 deployment |

## V9 — Communication

| # | Item | Status | Notes |
|---|------|--------|-------|
| 9.1 | HTTPS enforced in production | 🔲 | Hosting not decided; enforce at CDN/proxy level |
| 9.2 | HSTS header | 🔲 | Add when hosting is decided |
| 9.3 | Secure TLS configuration | 🔲 | Delegate to hosting provider (Cloudflare/Vercel) |

## V10 — Malicious Code

| # | Item | Status | Notes |
|---|------|--------|-------|
| 10.1 | `npm audit` run and high/critical fixed | ⚠️ | Run `npm audit --audit-level=high` before each deploy |
| 10.2 | Dependency lock file committed | ✅ | `package-lock.json` in repo |
| 10.3 | Dependabot or Renovate configured | 🔲 | Add `.github/dependabot.yml` in P10 |
| 10.4 | Secret scanning (trufflehog / GitHub secret scanning) | 🔲 | Enable in P10/P11 |

## V13 — API and Web Service

| # | Item | Status | Notes |
|---|------|--------|-------|
| 13.1 | Rate limiting on all public endpoints | ✅ | `checkRateLimit()` on login, checkout, quote, webhook |
| 13.2 | Webhook signature verified before processing | ✅ | `adapter.parseWebhook()` verifies; then re-fetches status from provider |
| 13.3 | Webhook handled idempotently | ✅ | Unique `(provider, provider_ref)` constraint on `payments` table |
| 13.4 | CAPTCHA on forms accessible to anonymous users | ✅ | Turnstile on admin login + checkout |
| 13.5 | CORS: only trusted origins allowed | ⚠️ | Next.js default; explicit allowed-origins config TODO for custom domains |
| 13.6 | CSP with nonce (no `unsafe-inline` for scripts) | ✅ | Per-request nonce generated in `proxy.ts` |

## V14 — Configuration

| # | Item | Status | Notes |
|---|------|--------|-------|
| 14.1 | No debug/stack-trace output in production | ✅ | `NODE_ENV=production` disables Next.js error overlay |
| 14.2 | Storage buckets: only product images are public | 🔲 | Verify in Supabase Storage → Bucket settings |
| 14.3 | No public RLS bypass (`USING (true)` without tenant filter) | ✅ | All RLS policies filter by tenant |

## Supabase Console Checklist (manual steps)

Go to https://supabase.com/dashboard/project/cyczkztstyyfpuwnhydl

| Step | Where | Status |
|------|-------|--------|
| Disable public sign-ups | Auth → Settings → Disable signup | 🔲 |
| Enable leaked-password protection | Auth → Settings → Security | 🔲 |
| Verify JWT expiry = 3600s | Auth → Settings → JWT expiry | 🔲 |
| Restrict redirect URLs to production domain | Auth → URL Configuration | 🔲 |
| Enable MFA requirement for all users | Auth → Settings → Multi-factor | 🔲 |
| Confirm product-images bucket is public, all others private | Storage → Buckets | 🔲 |
| Enable Point-in-Time Recovery (or note free-tier backup policy) | Database → Backups | 🔲 |

## Cloudflare Turnstile (manual steps)

1. Create a free account at https://dash.cloudflare.com → Turnstile
2. Add a site → choose **Managed** challenge type
3. Copy **Site Key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY=...` in `.env.local` and production secrets
4. Copy **Secret Key** → `TURNSTILE_SECRET_KEY=...` in `.env.local` (never `NEXT_PUBLIC_`)
5. Remove `TURNSTILE_SECRET_KEY=TURNSTILE_DEV_BYPASS` placeholder from `.env.local`

## npm audit

Run before every deploy:
```bash
npm audit --audit-level=high
```

Current status (run at implementation time): 🔲 TODO — run before first production deploy.

