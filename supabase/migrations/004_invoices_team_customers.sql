-- =====================================================================
-- 004_invoices_team_customers.sql
-- Legal-style invoices (gap-free numbering, immutable) + credit notes,
-- seller identity settings, customer list, team management helpers.
-- Run after 001, 002, 003 (TEST project first).
-- =====================================================================

-- ---------- 1) Seller identity (printed on invoices) ----------
alter table public.tenants
  add column legal_name             text,
  add column tax_id                 text,          -- matricule fiscal
  add column trade_register         text,          -- registre de commerce (optional)
  add column address                text,
  add column phone                  text,
  add column email                  text,
  add column timbre_fiscal_millimes bigint not null default 0 check (timbre_fiscal_millimes >= 0),
  add column invoice_footer         text;

grant update (legal_name, tax_id, trade_register, address, phone, email,
              timbre_fiscal_millimes, invoice_footer) on public.tenants to authenticated;

-- ---------- 2) Invoices & credit notes ----------
create type public.invoice_kind as enum ('invoice', 'credit_note');

create table public.invoice_counters (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind      public.invoice_kind not null,
  year      int not null,
  last_seq  int not null default 0,
  primary key (tenant_id, kind, year)
);
alter table public.invoice_counters enable row level security;   -- no policy: nobody but the functions

create table public.invoices (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  order_id   uuid not null,
  kind       public.invoice_kind not null,
  year       int not null,
  seq        int not null,
  number     text not null,                    -- 2026-0001  /  AV-2026-0001
  issued_at  timestamptz not null default now(),
  snapshot   jsonb not null,                   -- everything printed, frozen at issue time
  unique (tenant_id, kind, year, seq),
  unique (tenant_id, number),
  foreign key (order_id, tenant_id) references public.orders(id, tenant_id) on delete restrict
);
create unique index invoices_one_per_order_kind on public.invoices (order_id, kind);

alter table public.invoices enable row level security;
create policy invoices_read on public.invoices for select to authenticated
  using (public.is_member(tenant_id, array['owner','admin']::public.member_role[])
         and (select auth.jwt()->>'aal') = 'aal2');
-- No insert/update/delete policy: only the SECURITY DEFINER functions below can create rows.

-- Invoices are legal documents: never edited, never deleted (not even by the service role).
create or replace function public.invoices_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'invoices_are_immutable';
end;
$$;
create trigger trg_invoices_immutable before update or delete on public.invoices
  for each row execute function public.invoices_immutable();

-- Shared builder for the frozen document content.
create or replace function public.build_invoice_snapshot(p_tenant uuid, p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o record; t record; c record; lines jsonb; byrate jsonb;
begin
  select * into o from public.orders where id = p_order and tenant_id = p_tenant;
  select * into t from public.tenants where id = p_tenant;
  select * into c from public.customers where id = o.customer_id and tenant_id = p_tenant;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', i.name_snapshot, 'qty', i.quantity, 'unit_ttc', i.unit_price_millimes,
           'tva_rate', i.tva_rate, 'discount', i.discount_millimes, 'ht', i.line_ht_millimes,
           'tva', i.line_tva_millimes, 'ttc', i.line_ht_millimes + i.line_tva_millimes) order by i.name_snapshot), '[]'::jsonb)
    into lines
    from public.order_items i where i.order_id = p_order and i.tenant_id = p_tenant;

  select coalesce(jsonb_agg(jsonb_build_object('rate', r.rate, 'ht', r.ht, 'tva', r.tva, 'ttc', r.ht + r.tva)
                            order by r.rate desc), '[]'::jsonb)
    into byrate
    from (select rate, sum(ht)::bigint as ht, sum(tva)::bigint as tva
            from (select i.tva_rate as rate, i.line_ht_millimes as ht, i.line_tva_millimes as tva
                    from public.order_items i where i.order_id = p_order and i.tenant_id = p_tenant
                  union all
                  select o.shipping_tva_rate, o.shipping_ht_millimes, o.shipping_tva_millimes
                   where o.shipping_millimes > 0) x
           group by rate) r;

  return jsonb_build_object(
    'seller', jsonb_build_object('name', t.name, 'legal_name', coalesce(nullif(trim(t.legal_name), ''), t.name),
              'tax_id', t.tax_id, 'trade_register', t.trade_register, 'address', t.address,
              'phone', t.phone, 'email', t.email, 'footer', t.invoice_footer),
    'customer', jsonb_build_object('name', c.full_name, 'phone', c.phone, 'email', c.email,
              'address', o.shipping_address->>'address', 'city', o.shipping_address->>'city',
              'governorate', o.shipping_address->>'governorate'),
    'order_number', o.order_number, 'order_date', o.created_at, 'payment_method', o.payment_method,
    'lines', lines,
    'shipping', jsonb_build_object('ttc', o.shipping_millimes, 'ht', o.shipping_ht_millimes,
              'tva', o.shipping_tva_millimes, 'rate', o.shipping_tva_rate),
    'tva_by_rate', byrate,
    'totals', jsonb_build_object('subtotal', o.subtotal_millimes, 'discount', o.discount_millimes,
              'shipping', o.shipping_millimes, 'ht', o.total_millimes - o.tva_millimes, 'tva', o.tva_millimes,
              'ttc', o.total_millimes, 'timbre', t.timbre_fiscal_millimes,
              'net_to_pay', o.total_millimes + t.timbre_fiscal_millimes));
end;
$$;
revoke execute on function public.build_invoice_snapshot(uuid, uuid) from public, anon, authenticated;

create or replace function public.issue_invoice(p_tenant uuid, p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o record; t record; inv record; yr int; sq int; num text;
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[])
     or (select auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into o from public.orders where id = p_order and tenant_id = p_tenant for update;
  if not found then raise exception 'not_found'; end if;

  select id, number into inv from public.invoices where order_id = p_order and kind = 'invoice';
  if found then return jsonb_build_object('id', inv.id, 'number', inv.number); end if;   -- idempotent

  if o.status not in ('confirmed', 'shipped', 'delivered') then raise exception 'invalid_status'; end if;
  select * into t from public.tenants where id = p_tenant;
  if coalesce(trim(t.tax_id), '') = '' or coalesce(trim(t.address), '') = '' then
    raise exception 'seller_incomplete';
  end if;

  yr := extract(year from (now() at time zone 'Africa/Tunis'))::int;
  insert into public.invoice_counters (tenant_id, kind, year, last_seq) values (p_tenant, 'invoice', yr, 1)
  on conflict (tenant_id, kind, year) do update set last_seq = public.invoice_counters.last_seq + 1
  returning last_seq into sq;                      -- same transaction as the insert => no gaps
  num := yr || '-' || lpad(sq::text, 4, '0');

  insert into public.invoices (tenant_id, order_id, kind, year, seq, number, snapshot)
  values (p_tenant, p_order, 'invoice', yr, sq, num, public.build_invoice_snapshot(p_tenant, p_order))
  returning id into inv.id;
  return jsonb_build_object('id', inv.id, 'number', num);
end;
$$;

-- Credit note (avoir): issued automatically when an INVOICED order is cancelled/returned.
create or replace function public.issue_credit_note(p_tenant uuid, p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare inv record; cn record; yr int; sq int; num text; nid uuid;
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[])
     or (select auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select id, number, snapshot into inv from public.invoices where order_id = p_order and tenant_id = p_tenant and kind = 'invoice';
  if not found then raise exception 'no_invoice'; end if;
  select id, number into cn from public.invoices where order_id = p_order and kind = 'credit_note';
  if found then return jsonb_build_object('id', cn.id, 'number', cn.number); end if;   -- idempotent

  yr := extract(year from (now() at time zone 'Africa/Tunis'))::int;
  insert into public.invoice_counters (tenant_id, kind, year, last_seq) values (p_tenant, 'credit_note', yr, 1)
  on conflict (tenant_id, kind, year) do update set last_seq = public.invoice_counters.last_seq + 1
  returning last_seq into sq;
  num := 'AV-' || yr || '-' || lpad(sq::text, 4, '0');

  insert into public.invoices (tenant_id, order_id, kind, year, seq, number, snapshot)
  values (p_tenant, p_order, 'credit_note', yr, sq, num, inv.snapshot || jsonb_build_object('credit_note_for', inv.number))
  returning id into nid;
  return jsonb_build_object('id', nid, 'number', num);
end;
$$;

revoke execute on function public.issue_invoice(uuid, uuid), public.issue_credit_note(uuid, uuid) from public, anon;
grant  execute on function public.issue_invoice(uuid, uuid), public.issue_credit_note(uuid, uuid) to authenticated;

-- cancel_order (from 003) now also issues the credit note when the order had an invoice.
create or replace function public.cancel_order(p_tenant uuid, p_order uuid, p_reason text, p_kind text default 'cancelled')
returns void language plpgsql security invoker set search_path = '' as $$
declare cur public.order_status;
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind not in ('cancelled', 'returned') then raise exception 'invalid_kind'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;

  select status into cur from public.orders where id = p_order and tenant_id = p_tenant for update;
  if not found then raise exception 'not_found'; end if;
  if not ((p_kind = 'cancelled' and cur in ('pending', 'confirmed', 'shipped'))
       or (p_kind = 'returned'  and cur in ('shipped', 'delivered'))) then
    raise exception 'invalid_transition';
  end if;

  update public.product_variants v
     set stock = v.stock + i.quantity
    from public.order_items i
   where i.order_id = p_order and i.tenant_id = p_tenant and i.variant_id = v.id
     and v.tenant_id = p_tenant and v.track_stock;

  update public.orders
     set status = p_kind::public.order_status, cancelled_at = now(), cancel_reason = left(p_reason, 500),
         payment_status = case when payment_status = 'paid' then 'refunded' else payment_status end
   where id = p_order and tenant_id = p_tenant;

  if exists (select 1 from public.invoices where order_id = p_order and tenant_id = p_tenant and kind = 'invoice') then
    perform public.issue_credit_note(p_tenant, p_order);
  end if;
end;
$$;

-- ---------- 3) Customer list with stats ----------
create or replace function public.customer_list(p_tenant uuid, p_q text, p_limit int, p_offset int)
returns table (id uuid, full_name text, phone text, email text, orders_count bigint,
               spent_millimes bigint, last_order_at timestamptz, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.full_name, c.phone, c.email,
         count(o.id) filter (where o.status in ('confirmed','shipped','delivered')),
         coalesce(sum(o.total_millimes) filter (where o.status in ('confirmed','shipped','delivered')), 0)::bigint,
         max(o.created_at),
         count(*) over ()
    from public.customers c
    left join public.orders o on o.customer_id = c.id and o.tenant_id = c.tenant_id
   where c.tenant_id = p_tenant and public.is_member(p_tenant)
     and (coalesce(p_q, '') = ''
          or position(lower(p_q) in lower(c.full_name)) > 0
          or position(p_q in c.phone) > 0)
   group by c.id
   order by max(o.created_at) desc nulls last, c.created_at desc
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;
grant execute on function public.customer_list(uuid, text, int, int) to authenticated;
revoke execute on function public.customer_list(uuid, text, int, int) from anon;

-- ---------- 4) Team management ----------
create or replace function public.list_team(p_tenant uuid)
returns table (user_id uuid, email text, role public.member_role, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.created_at
      from public.tenant_members m join auth.users u on u.id = m.user_id
     where m.tenant_id = p_tenant order by m.created_at;
end;
$$;
revoke execute on function public.list_team(uuid) from public, anon;
grant  execute on function public.list_team(uuid) to authenticated;

-- Server only (service role): look up an existing account by email.
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant  execute on function public.user_id_by_email(text) to service_role;

-- A shop can never end up without an owner.
create or replace function public.protect_last_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'DELETE' and old.role = 'owner') or (tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner') then
    if exists (select 1 from public.tenants where id = old.tenant_id)
       and not exists (select 1 from public.tenant_members
                        where tenant_id = old.tenant_id and role = 'owner' and user_id <> old.user_id) then
      raise exception 'last_owner';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger trg_protect_last_owner before update or delete on public.tenant_members
  for each row execute function public.protect_last_owner();
