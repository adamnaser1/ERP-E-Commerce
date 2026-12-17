-- =====================================================================
-- 003_orders_accounting.sql
-- Orders, TVA accounting, cancellations, fiscal reports, shop settings.
-- Conventions: prices are TTC (VAT included) in integer millimes.
--   HT  = round(TTC / (1 + rate/100));   TVA = TTC - HT   (so HT + TVA == TTC, always)
-- Run after 001 and 002 (TEST project first).
-- =====================================================================

-- ---------- 1) Shop settings + order accounting columns ----------
alter table public.tenants
  add column shipping_fee_millimes        bigint not null default 0 check (shipping_fee_millimes >= 0),
  add column free_shipping_over_millimes  bigint check (free_shipping_over_millimes >= 0),
  add column shipping_tva_rate            numeric(4,2) not null default 19.00 check (shipping_tva_rate between 0 and 100);

alter table public.orders
  add column shipping_tva_rate      numeric(4,2) not null default 19.00,
  add column shipping_ht_millimes   bigint not null default 0,
  add column shipping_tva_millimes  bigint not null default 0,
  add column cancelled_at           timestamptz,
  add column cancel_reason          text,
  add constraint orders_total_consistent
    check (total_millimes = subtotal_millimes - discount_millimes + shipping_millimes);

alter table public.order_items
  add column discount_millimes  bigint not null default 0,
  add column line_ht_millimes   bigint not null default 0,
  add column line_tva_millimes  bigint not null default 0;

-- ---------- 2) Close a hole from 001: owners could edit ANY tenant column ----------
-- (slug, custom_domain, is_active belong to the platform, not to the shop owner.)
revoke update on public.tenants from authenticated;
grant update (name, default_locale, locales, shipping_fee_millimes,
              free_shipping_over_millimes, shipping_tva_rate) on public.tenants to authenticated;

create policy require_mfa_update on public.tenants as restrictive for update to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2');

-- ---------- 3) save_product: now with category ----------
create or replace function public.save_product(p_tenant uuid, p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid  uuid := nullif(p->>'id', '')::uuid;
  cid  uuid := nullif(p->>'category_id', '')::uuid;
  v    jsonb;
  vid  uuid;
  keep uuid[] := '{}';
  imgs text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))), '{}');
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if pid is null then
    insert into public.products (tenant_id, category_id, slug, name, description, images, status, tva_rate)
    values (p_tenant, cid, p->>'slug', p->'name', coalesce(p->'description', '{}'::jsonb), imgs,
            (p->>'status')::public.product_status, (p->>'tva_rate')::numeric)
    returning id into pid;
  else
    update public.products
       set category_id = cid, slug = p->>'slug', name = p->'name',
           description = coalesce(p->'description', '{}'::jsonb), images = imgs,
           status = (p->>'status')::public.product_status, tva_rate = (p->>'tva_rate')::numeric
     where id = pid and tenant_id = p_tenant;
    if not found then raise exception 'product not found' using errcode = 'P0002'; end if;
  end if;

  for v in select * from jsonb_array_elements(coalesce(p->'variants', '[]'::jsonb)) loop
    vid := nullif(v->>'id', '')::uuid;
    if vid is null then
      insert into public.product_variants (tenant_id, product_id, sku, options, price_millimes, compare_at_millimes, stock)
      values (p_tenant, pid, nullif(v->>'sku', ''), jsonb_build_object('label', coalesce(v->>'label', '')),
              (v->>'price_millimes')::bigint, nullif(v->>'compare_at_millimes', '')::bigint, (v->>'stock')::int)
      returning id into vid;
    else
      update public.product_variants
         set sku = nullif(v->>'sku', ''), options = jsonb_build_object('label', coalesce(v->>'label', '')),
             price_millimes = (v->>'price_millimes')::bigint,
             compare_at_millimes = nullif(v->>'compare_at_millimes', '')::bigint,
             stock = (v->>'stock')::int
       where id = vid and product_id = pid and tenant_id = p_tenant;
      if not found then raise exception 'variant not found' using errcode = 'P0002'; end if;
    end if;
    keep := keep || vid;
  end loop;

  delete from public.product_variants
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep));
  return pid;
end;
$$;

-- ---------- 4) place_order: the ONLY way an order is created by customers ----------
-- Prices, stock, promo, VAT and shipping are ALL computed here from the database.
-- Nothing price-related from the browser is trusted. SERVER (service role) only.
create or replace function public.place_order(p_tenant uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t        record;
  v        record;
  promo    record;
  it       jsonb;
  q        int;
  n        int := 0;
  i        int;
  ids      uuid[] := '{}';  qtys   int[]    := '{}';  names  text[]    := '{}';
  prices   bigint[] := '{}'; rates numeric[] := '{}';  tots   bigint[]  := '{}';
  v_name   text;
  subtotal bigint := 0;     discount bigint := 0;  allocated bigint := 0;  ld bigint;
  net      bigint;          ht bigint;             tva bigint;             tva_total bigint := 0;
  ship     bigint;          ship_ht bigint;        ship_tva bigint;        total bigint;
  v_code   text := upper(nullif(trim(p->>'promo_code'), ''));
  v_method text := coalesce(p->>'payment_method', 'cod');
  v_cname  text := left(trim(coalesce(p#>>'{customer,name}', '')), 120);
  v_phone  text := regexp_replace(coalesce(p#>>'{customer,phone}', ''), '[\s.-]', '', 'g');
  v_email  text := nullif(left(trim(coalesce(p#>>'{customer,email}', '')), 254), '');
  cust     uuid; oid uuid; onum bigint;
begin
  select * into t from public.tenants where id = p_tenant and is_active;
  if not found then raise exception 'unknown_shop'; end if;

  if v_method not in ('cod', 'konnect', 'flouci', 'paymee') then raise exception 'invalid_payment_method'; end if;
  if v_cname = '' or v_phone !~ '^(\+216|00216)?[0-9]{8}$' then raise exception 'invalid_customer'; end if;
  if jsonb_typeof(p->'shipping_address') <> 'object'
     or coalesce(p#>>'{shipping_address,address}', '') = ''
     or coalesce(p#>>'{shipping_address,city}', '') = ''
     or length(p->>'shipping_address') > 2000 then raise exception 'invalid_address'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 50 then
    raise exception 'invalid_items';
  end if;

  -- Merge duplicate variants; lock in id order so concurrent orders cannot deadlock.
  for it in
    select jsonb_build_object('id', (e->>'variant_id')::uuid, 'qty', sum((e->>'qty')::int))
      from jsonb_array_elements(p->'items') e
     group by (e->>'variant_id')::uuid
     order by (e->>'variant_id')::uuid
  loop
    q := (it->>'qty')::int;
    if q < 1 or q > 100 then raise exception 'invalid_qty'; end if;

    select pv.id, pv.price_millimes, pv.stock, pv.track_stock, pv.options->>'label' as label,
           pr.name as pname, pr.tva_rate, pr.status
      into v
      from public.product_variants pv
      join public.products pr on pr.id = pv.product_id and pr.tenant_id = pv.tenant_id
     where pv.id = (it->>'id')::uuid and pv.tenant_id = p_tenant
       for update of pv;
    if not found or v.status <> 'active' then raise exception 'unavailable'; end if;
    if v.track_stock and v.stock < q then raise exception 'out_of_stock'; end if;

    v_name := coalesce(v.pname->>t.default_locale, (select value from jsonb_each_text(v.pname) limit 1), '');
    if coalesce(v.label, '') <> '' then v_name := v_name || ' - ' || v.label; end if;

    ids    := ids    || v.id;               qtys   := qtys   || q;
    names  := names  || left(v_name, 250);  prices := prices || v.price_millimes;
    rates  := rates  || v.tva_rate;         tots   := tots   || (v.price_millimes * q);
    subtotal := subtotal + v.price_millimes * q;
    n := n + 1;
  end loop;

  -- Promo code (percent or fixed amount)
  if v_code is not null then
    select * into promo from public.promotions
     where tenant_id = p_tenant and upper(code) = v_code and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (usage_limit is null or used_count < usage_limit)
       for update;
    if not found then raise exception 'invalid_promo'; end if;
    discount := case when promo.type = 'percent' then (subtotal * promo.value) / 100
                     else least(promo.value, subtotal) end;
    update public.promotions set used_count = used_count + 1 where id = promo.id;
  end if;

  -- Customer (re-use by phone within this shop)
  select id into cust from public.customers where tenant_id = p_tenant and phone = v_phone limit 1;
  if cust is null then
    insert into public.customers (tenant_id, full_name, phone, email)
    values (p_tenant, v_cname, v_phone, v_email) returning id into cust;
  else
    update public.customers set full_name = v_cname, email = coalesce(v_email, email) where id = cust;
  end if;

  -- Split the discount across lines (proportional; last line absorbs rounding), then VAT per line.
  -- Line values are computed first so the order header can be inserted with final totals.
  declare
    l_disc bigint[] := '{}'; l_ht bigint[] := '{}'; l_tva bigint[] := '{}';
  begin
    for i in 1..n loop
      if discount = 0 then ld := 0;
      elsif i < n then ld := (discount * tots[i]) / subtotal;
      else ld := least(discount - allocated, tots[i]);
      end if;
      allocated := allocated + ld;
      net := tots[i] - ld;
      ht  := round(net::numeric / (1 + rates[i] / 100));
      tva := net - ht;
      l_disc := l_disc || ld; l_ht := l_ht || ht; l_tva := l_tva || tva;
      tva_total := tva_total + tva;
    end loop;
    discount := allocated;

    ship := case when t.free_shipping_over_millimes is not null
                  and subtotal - discount >= t.free_shipping_over_millimes then 0
                 else t.shipping_fee_millimes end;
    ship_ht  := round(ship::numeric / (1 + t.shipping_tva_rate / 100));
    ship_tva := ship - ship_ht;
    total    := subtotal - discount + ship;

    insert into public.orders (tenant_id, customer_id, payment_method, payment_status, shipping_address,
                               promo_code, subtotal_millimes, discount_millimes, tva_millimes, shipping_millimes,
                               total_millimes, shipping_tva_rate, shipping_ht_millimes, shipping_tva_millimes)
    values (p_tenant, cust, v_method, (case when v_method = 'cod' then 'unpaid' else 'pending' end)::public.payment_status,
            p->'shipping_address', v_code, subtotal, discount, tva_total + ship_tva, ship,
            total, t.shipping_tva_rate, ship_ht, ship_tva)
    returning id, order_number into oid, onum;

    for i in 1..n loop
      insert into public.order_items (tenant_id, order_id, variant_id, name_snapshot, unit_price_millimes,
                                      quantity, tva_rate, discount_millimes, line_ht_millimes, line_tva_millimes)
      values (p_tenant, oid, ids[i], names[i], prices[i], qtys[i], rates[i], l_disc[i], l_ht[i], l_tva[i]);
      update public.product_variants set stock = stock - qtys[i] where id = ids[i] and track_stock;
    end loop;
  end;

  return jsonb_build_object('order_id', oid, 'order_number', onum, 'total_millimes', total);
end;
$$;
revoke execute on function public.place_order(uuid, jsonb) from public, anon, authenticated;
grant  execute on function public.place_order(uuid, jsonb) to service_role;

-- ---------- 5) Order workflow (run with the CALLER's permissions: RLS + MFA apply) ----------
create or replace function public.advance_order(p_tenant uuid, p_order uuid, p_to public.order_status) returns void
language plpgsql security invoker set search_path = '' as $$
declare cur public.order_status; method text;
begin
  if not public.is_member(p_tenant) then raise exception 'forbidden' using errcode = '42501'; end if;
  select status, payment_method into cur, method from public.orders
   where id = p_order and tenant_id = p_tenant for update;
  if not found then raise exception 'not_found'; end if;
  if not ((cur = 'pending' and p_to = 'confirmed') or (cur = 'confirmed' and p_to = 'shipped')
          or (cur = 'shipped' and p_to = 'delivered')) then
    raise exception 'invalid_transition';
  end if;
  update public.orders
     set status = p_to,
         payment_status = case when p_to = 'delivered' and method = 'cod' then 'paid' else payment_status end
   where id = p_order and tenant_id = p_tenant;
end;
$$;

-- Cancel (before delivery) or mark returned (after shipping). Puts stock back. Owner/admin only.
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
end;
$$;

-- ---------- 6) Fiscal & sales reports (owner/admin only; Africa/Tunis dates) ----------
-- Counted as sales: confirmed, shipped, delivered. Pending/cancelled/returned are excluded.
create or replace function public.tax_report(p_tenant uuid, p_from date, p_to date)
returns table (tva_rate numeric, base_ht bigint, tva bigint, ttc bigint)
language sql stable security invoker set search_path = '' as $$
  with o as (
    select id, shipping_tva_rate, shipping_ht_millimes, shipping_tva_millimes
      from public.orders
     where tenant_id = p_tenant
       and status in ('confirmed', 'shipped', 'delivered')
       and (created_at at time zone 'Africa/Tunis')::date between p_from and p_to
       and public.is_member(p_tenant, array['owner','admin']::public.member_role[])
  ), lines as (
    select i.tva_rate as rate, i.line_ht_millimes as ht, i.line_tva_millimes as tva
      from public.order_items i join o on o.id = i.order_id where i.tenant_id = p_tenant
    union all
    select shipping_tva_rate, shipping_ht_millimes, shipping_tva_millimes
      from o where shipping_ht_millimes + shipping_tva_millimes > 0
  )
  select rate, sum(ht)::bigint, sum(tva)::bigint, sum(ht + tva)::bigint
    from lines group by rate order by rate desc;
$$;

create or replace function public.sales_summary(p_tenant uuid, p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'orders',          count(*) filter (where status in ('confirmed','shipped','delivered')),
    'revenue_ttc',     coalesce(sum(total_millimes)    filter (where status in ('confirmed','shipped','delivered')), 0),
    'tva',             coalesce(sum(tva_millimes)      filter (where status in ('confirmed','shipped','delivered')), 0),
    'discount',        coalesce(sum(discount_millimes) filter (where status in ('confirmed','shipped','delivered')), 0),
    'shipping',        coalesce(sum(shipping_millimes) filter (where status in ('confirmed','shipped','delivered')), 0),
    'pending_count',   count(*) filter (where status = 'pending'),
    'cancelled_count', count(*) filter (where status in ('cancelled','returned')),
    'cancelled_total', coalesce(sum(total_millimes) filter (where status in ('cancelled','returned')), 0))
  from public.orders
  where tenant_id = p_tenant
    and (created_at at time zone 'Africa/Tunis')::date between p_from and p_to
    and public.is_member(p_tenant, array['owner','admin']::public.member_role[]);
$$;

create or replace function public.top_products(p_tenant uuid, p_from date, p_to date, p_limit int default 10)
returns table (name text, qty bigint, revenue bigint)
language sql stable security invoker set search_path = '' as $$
  select i.name_snapshot, sum(i.quantity)::bigint, sum(i.line_ht_millimes + i.line_tva_millimes)::bigint
    from public.order_items i
    join public.orders o on o.id = i.order_id and o.tenant_id = i.tenant_id
   where i.tenant_id = p_tenant
     and o.status in ('confirmed', 'shipped', 'delivered')
     and (o.created_at at time zone 'Africa/Tunis')::date between p_from and p_to
     and public.is_member(p_tenant, array['owner','admin']::public.member_role[])
   group by i.name_snapshot
   order by 3 desc
   limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.advance_order(uuid, uuid, public.order_status),
                           public.cancel_order(uuid, uuid, text, text),
                           public.tax_report(uuid, date, date),
                           public.sales_summary(uuid, date, date),
                           public.top_products(uuid, date, date, int) from public, anon;
grant  execute on function public.advance_order(uuid, uuid, public.order_status),
                           public.cancel_order(uuid, uuid, text, text),
                           public.tax_report(uuid, date, date),
                           public.sales_summary(uuid, date, date),
                           public.top_products(uuid, date, date, int) to authenticated;
