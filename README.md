# Shop platform v4 (multi-tenant storefront core + complete admin)

## Setup (first time)
1. npx create-next-app@latest shop --ts --tailwind --app --src-dir --eslint --import-alias "@/*"
   cd shop && npm i next-intl @supabase/supabase-js @supabase/ssr zod server-only exceljs
2. Delete the generated src/app/page.tsx, src/app/layout.tsx, src/app/globals.css.
   Copy this package over the project (same paths; it replaces next.config.ts, which keeps the Tailwind rule).
3. Copy .env.example to .env.local and fill in your Supabase keys.
4. Supabase SQL editor (TEST project): run supabase/migrations 001, 002, 003, then 004 (in order).
5. Supabase dashboard > Authentication: keep email+password; turn OFF "Allow new users to sign up"; make sure TOTP (MFA) is enabled.
6. First admin: Authentication > Users > Add user, copy its UUID, then in the SQL editor:
   insert into tenants (slug, name) values ('demo', 'Boutique Demo');
   insert into tenant_themes (tenant_id) select id from tenants where slug = 'demo';
   insert into tenant_members (tenant_id, user_id, role)
     values ((select id from tenants where slug = 'demo'), '<USER-UUID>', 'owner');
7. npm run dev -> http://localhost:3000/fr/admin

## Already upgrading from v3?
Run only 004_invoices_team_customers.sql and copy the new files over (messages/*.json and the settings, orders and layout files changed).
From v2: run 003 and 004, `npm i exceljs`, copy everything.

## Create a TEST order (until the storefront checkout UI exists)
Create a product first (admin > Products), then in the SQL editor:
   select id, sku, price_millimes from product_variants limit 5;
   select public.place_order(
     (select id from tenants where slug = 'demo'),
     jsonb_build_object(
       'payment_method', 'cod',
       'customer', jsonb_build_object('name', 'Test Client', 'phone', '98123456'),
       'shipping_address', jsonb_build_object('address', '12 rue de la Liberté', 'city', 'Sfax'),
       'items', jsonb_build_array(jsonb_build_object('variant_id', '<VARIANT-UUID>', 'qty', 2))));
Then follow it in Admin > Orders: confirm -> ship -> deliver, or cancel it with a reason.

## Test checklist (v4 additions first)
- Settings > Tax identity: fill legal name, tax ID, address (and stamp duty only if your accountant confirms it).
- Orders > an order you confirmed > "Generate invoice": number 2026-0001; open it, print / save as PDF (works in Arabic too). Issue a second one: 0002, no gaps.
- Try issuing an invoice before filling the tax identity: you get a clear error.
- Cancel an INVOICED order: a credit note AV-2026-0001 appears on the order. Cancel a non-invoiced one: no credit note.
- Orders > New order: create a phone order (customer, address, items, promo); check stock and totals.
- Customers: search by name/phone, open a customer, see their orders and total spent.
- Team (owner): create a staff account with the generated password; log in with it in a private window (it must enrol 2FA), then change the password in My account. Owners cannot be edited or removed here, and the last owner can never be removed.
- Activity log: every action above is listed with the author's email.

## Test checklist (earlier steps)
- Orders: stock drops when the order is placed and comes back when you cancel/return it.
- Reports: the cancelled order disappears from the TVA table; confirmed ones appear. Download the Excel + both CSVs and open them.
- Money check: 2 x 25.000 TND, TVA 19%, promo 10%, shipping 7.000 => total 52.000, HT 43.697, TVA 8.303.
- Staff user (role 'staff'): sees only Dashboard + Orders; cannot cancel or open reports.
- Second tenant owner cannot see or change the first shop's data (404 / empty).
- Settings: set shipping fee and free-shipping threshold, place another test order, check the totals.
- Query: select * from audit_log order by id desc; every admin action is recorded.

## Notes
- Prices are stored VAT-inclusive (TTC). HT = round(TTC / (1 + rate)), TVA = TTC - HT. Discounts are split across lines before VAT.
- Counted as sales: confirmed, shipped, delivered. Pending, cancelled and returned are excluded. Reports are indicative: have an accountant validate them.
- Next.js 16: src/proxy.ts (on Next 15 rename to middleware.ts and export `middleware`).
- If your scaffold used postcss.config.mjs for Tailwind, delete the `turbopack` block in next.config.ts.
- Base domain 'yourplatform.com' appears in get_storefront() (SQL) and src/lib/tenant.ts: change both.
- Service-role client (src/lib/supabase/admin.ts) bypasses RLS: always filter by tenant_id.
- Invoices are printable pages (browser Print > Save as PDF): this keeps Arabic text correct. Invoices and credit notes can never be edited or deleted (database trigger).
- Lost authenticator: reset the factor from the Supabase dashboard (Users > the user > MFA).
