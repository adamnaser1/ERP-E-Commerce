-- =====================================================================
-- 001_multitenant_schema.sql
-- Multi-tenant e-commerce core (Supabase / Postgres)
-- Rules:
--   * Every business table has tenant_id. RLS is ON for every table.
--   * Money is stored as integer millimes (1 TND = 1000). Never floats.
--   * Children reference parents with (id, tenant_id) composite FKs, so a
--     row can never point at another tenant's parent, even by mistake.
--   * Public storefront never writes directly: checkout goes through your
--     server (service role), which recomputes prices from the DB.
-- Run in a TEST Supabase project first.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- ENUMS ----------
create type public.member_role    as enum ('owner', 'admin', 'staff');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.order_status   as enum ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned');
create type public.payment_status as enum ('unpaid', 'pending', 'paid', 'failed', 'refunded');
create type public.promo_type     as enum ('percent', 'fixed');

-- ---------- TENANTS & ACCESS ----------
create table public.tenants (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  name           text not null,
  custom_domain  text unique,
  default_locale text not null default 'fr',
  locales        text[] not null default array['fr', 'ar'],
  currency       text not null default 'TND',
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table public.tenant_members (
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index on public.tenant_members (user_id);

-- You (the platform owner). Insert your own auth user id manually.
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- ---------- HELPER FUNCTIONS (used by policies) ----------
create or replace function public.is_member(
  t uuid,
  roles public.member_role[] default array['owner','admin','staff']::public.member_role[]
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members m
    where m.tenant_id = t
      and m.user_id = (select auth.uid())
      and m.role = any (roles)
  );
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins p where p.user_id = (select auth.uid())
  );
$$;

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- THEME & FEATURE FLAGS ----------
create table public.tenant_themes (
  tenant_id   uuid primary key references public.tenants(id) on delete cascade,
  tokens      jsonb not null default '{}'::jsonb,   -- validated by Zod in the app (see theme.ts)
  logo_url    text,
  favicon_url text,
  updated_at  timestamptz not null default now()
);
create trigger trg_themes_updated before update on public.tenant_themes
  for each row execute function public.set_updated_at();

-- Paid add-ons, e.g. 'analytics', 'ai_chatbot', 'ai_reports'.
-- Only YOU (platform admin) can switch these on.
create table public.tenant_features (
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  feature    text not null,
  enabled    boolean not null default false,
  expires_at timestamptz,
  primary key (tenant_id, feature)
);

create table public.tenant_counters (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  order_seq bigint not null default 0
);

-- ---------- CATALOG ----------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  parent_id  uuid,
  slug       text not null,
  name       jsonb not null,                -- {"fr":"Robes","ar":"فساتين"}
  position   int not null default 0,
  is_active  boolean not null default true,
  unique (id, tenant_id),
  unique (tenant_id, slug),
  foreign key (parent_id, tenant_id) references public.categories(id, tenant_id) on delete set null (parent_id)
);

create table public.products (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  category_id uuid,
  slug        text not null,
  name        jsonb not null,
  description jsonb not null default '{}'::jsonb,
  images      text[] not null default '{}',
  status      public.product_status not null default 'draft',
  tva_rate    numeric(4,2) not null default 19.00 check (tva_rate between 0 and 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, slug),
  foreign key (category_id, tenant_id) references public.categories(id, tenant_id) on delete set null (category_id)
);
create index on public.products (tenant_id, status);
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_variants (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null,
  product_id          uuid not null,
  sku                 text,
  options             jsonb not null default '{}'::jsonb,   -- {"size":"M","color":"Noir"}
  price_millimes      bigint not null check (price_millimes >= 0),
  compare_at_millimes bigint check (compare_at_millimes >= 0),
  stock               int not null default 0 check (stock >= 0),
  track_stock         boolean not null default true,
  updated_at          timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, sku),
  foreign key (product_id, tenant_id) references public.products(id, tenant_id) on delete cascade
);
create index on public.product_variants (tenant_id, product_id);
create trigger trg_variants_updated before update on public.product_variants
  for each row execute function public.set_updated_at();

create table public.promotions (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  code        text not null,
  type        public.promo_type not null,
  value       bigint not null check (value > 0),   -- percent (1-100) or millimes
  starts_at   timestamptz,
  ends_at     timestamptz,
  usage_limit int,
  used_count  int not null default 0,
  is_active   boolean not null default true,
  unique (tenant_id, code),
  check (type <> 'percent' or value <= 100)
);

-- ---------- CUSTOMERS & ORDERS (personal data!) ----------
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  full_name  text not null,
  phone      text,
  email      text,
  created_at timestamptz not null default now(),
  unique (id, tenant_id)
);
create index on public.customers (tenant_id);

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  order_number     bigint not null,
  customer_id      uuid,
  status           public.order_status not null default 'pending',
  payment_method   text not null default 'cod',        -- cod | konnect | flouci | paymee ...
  payment_status   public.payment_status not null default 'unpaid',
  shipping_address jsonb not null default '{}'::jsonb,
  promo_code       text,
  subtotal_millimes  bigint not null check (subtotal_millimes >= 0),
  discount_millimes  bigint not null default 0 check (discount_millimes >= 0),
  tva_millimes       bigint not null default 0 check (tva_millimes >= 0),
  shipping_millimes  bigint not null default 0 check (shipping_millimes >= 0),
  total_millimes     bigint not null check (total_millimes >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, order_number),
  foreign key (customer_id, tenant_id) references public.customers(id, tenant_id) on delete set null (customer_id)
);
create index on public.orders (tenant_id, created_at desc);
create index on public.orders (tenant_id, status);
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

-- Per-tenant sequential order numbers (#1, #2, ...)
create or replace function public.assign_order_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  insert into public.tenant_counters (tenant_id, order_seq) values (new.tenant_id, 1)
  on conflict (tenant_id) do update set order_seq = public.tenant_counters.order_seq + 1
  returning order_seq into n;
  new.order_number = n;
  return new;
end;
$$;
create trigger trg_orders_number before insert on public.orders
  for each row execute function public.assign_order_number();

create table public.order_items (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null,
  order_id              uuid not null,
  variant_id            uuid,
  name_snapshot         text not null,                 -- product name at purchase time
  unit_price_millimes   bigint not null check (unit_price_millimes >= 0),
  quantity              int not null check (quantity > 0),
  tva_rate              numeric(4,2) not null default 19.00,
  foreign key (order_id, tenant_id)   references public.orders(id, tenant_id) on delete cascade,
  foreign key (variant_id, tenant_id) references public.product_variants(id, tenant_id) on delete set null (variant_id)
);
create index on public.order_items (tenant_id, order_id);

-- Written ONLY by your server (webhooks, service role). Never by clients.
create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  order_id        uuid not null,
  provider        text not null,
  provider_ref    text,
  amount_millimes bigint not null check (amount_millimes >= 0),
  status          public.payment_status not null default 'pending',
  raw_payload     jsonb,
  created_at      timestamptz not null default now(),
  unique (provider, provider_ref),                     -- idempotent webhooks
  foreign key (order_id, tenant_id) references public.orders(id, tenant_id) on delete cascade
);
create index on public.payments (tenant_id, order_id);

-- Append-only log of admin AND chatbot actions.
create table public.audit_log (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  actor_id   uuid,
  actor_type text not null default 'user' check (actor_type in ('user', 'ai', 'system')),
  action     text not null,
  entity     text,
  entity_id  uuid,
  diff       jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (tenant_id, created_at desc);

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table public.tenants          enable row level security;
alter table public.tenant_members   enable row level security;
alter table public.platform_admins  enable row level security;
alter table public.tenant_themes    enable row level security;
alter table public.tenant_features  enable row level security;
alter table public.tenant_counters  enable row level security;  -- no policy = nobody
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.promotions       enable row level security;
alter table public.customers        enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.payments         enable row level security;
alter table public.audit_log        enable row level security;
-- platform_admins: no policy = only service role can read/write.

-- Tenants / members / theme / features
create policy tenants_read on public.tenants for select to authenticated
  using (public.is_member(id) or public.is_platform_admin());
create policy tenants_update on public.tenants for update to authenticated
  using (public.is_member(id, array['owner']::public.member_role[]))
  with check (public.is_member(id, array['owner']::public.member_role[]));

create policy members_read on public.tenant_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_member(tenant_id, array['owner','admin']::public.member_role[]));
create policy members_manage on public.tenant_members for all to authenticated
  using (public.is_member(tenant_id, array['owner']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner']::public.member_role[]));

create policy themes_read on public.tenant_themes for select to authenticated
  using (public.is_member(tenant_id));
create policy themes_manage on public.tenant_themes for all to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

create policy features_read on public.tenant_features for select to authenticated
  using (public.is_member(tenant_id) or public.is_platform_admin());
create policy features_manage on public.tenant_features for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Catalog: public can read ACTIVE items; owner/admin manage.
create policy categories_read on public.categories for select to anon, authenticated
  using (is_active or public.is_member(tenant_id));
create policy categories_manage on public.categories for all to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

create policy products_read on public.products for select to anon, authenticated
  using (status = 'active' or public.is_member(tenant_id));
create policy products_manage on public.products for all to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

create policy variants_read on public.product_variants for select to anon, authenticated
  using (exists (
    select 1 from public.products p
    where p.id = product_id and p.tenant_id = product_variants.tenant_id
      and (p.status = 'active' or public.is_member(p.tenant_id))
  ));
create policy variants_manage on public.product_variants for all to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

-- Promotions: staff-side only (customers validate codes through your server).
create policy promos_manage on public.promotions for all to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

-- Customers / orders: any member can read & update; creation by server (or admin for phone orders).
create policy customers_read on public.customers for select to authenticated
  using (public.is_member(tenant_id));
create policy customers_update on public.customers for update to authenticated
  using (public.is_member(tenant_id)) with check (public.is_member(tenant_id));

create policy orders_read on public.orders for select to authenticated
  using (public.is_member(tenant_id));
create policy orders_update on public.orders for update to authenticated
  using (public.is_member(tenant_id)) with check (public.is_member(tenant_id));
create policy orders_insert_admin on public.orders for insert to authenticated
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

create policy order_items_read on public.order_items for select to authenticated
  using (public.is_member(tenant_id));
create policy order_items_insert_admin on public.order_items for insert to authenticated
  with check (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

-- Payments & audit: read-only for owner/admin. No write policies at all.
create policy payments_read on public.payments for select to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));
create policy audit_read on public.audit_log for select to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[]));

-- Defense in depth: anonymous visitors get NOTHING on sensitive tables.
revoke all on public.customers, public.orders, public.order_items, public.payments,
              public.audit_log, public.promotions, public.tenant_members,
              public.tenant_features, public.tenant_themes, public.tenants,
              public.tenant_counters, public.platform_admins from anon;

-- ---------- STOREFRONT LOOKUP (safe, limited columns) ----------
-- Resolves a hostname to a tenant + theme without exposing the tenants table.
-- CHANGE 'yourplatform.com' to your real base domain.
create or replace function public.get_storefront(p_host text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'currency', t.currency,
    'default_locale', t.default_locale, 'locales', t.locales,
    'theme', jsonb_build_object('tokens', th.tokens, 'logo_url', th.logo_url, 'favicon_url', th.favicon_url)
  )
  from public.tenants t
  left join public.tenant_themes th on th.tenant_id = t.id
  where t.is_active
    and (t.custom_domain = lower(p_host) or (t.slug || '.yourplatform.com') = lower(p_host))
  limit 1;
$$;
grant execute on function public.get_storefront(text) to anon, authenticated;

-- =====================================================================
-- ISOLATION TEST (run as two different users after seeding two tenants):
--   1. User A (member of tenant A) selects from orders  -> only A's rows.
--   2. User A tries: insert into products (tenant_id = <B's id>, ...) -> must FAIL.
--   3. Anonymous: select from orders -> permission denied.
--   4. User A tries: update tenant_features set enabled = true -> must FAIL.
-- =====================================================================
