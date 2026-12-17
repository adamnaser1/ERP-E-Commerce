-- 016_shipping_zones.sql
-- Regional Shipping Zones and Delivery Rules for Tunisia

CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_ar text,
  governorates text[] NOT NULL DEFAULT '{}',
  fee_millimes bigint NOT NULL CHECK (fee_millimes >= 0),
  free_shipping_over_millimes bigint CHECK (free_shipping_over_millimes IS NULL OR free_shipping_over_millimes >= 0),
  estimated_delivery text NOT NULL DEFAULT '24h - 48h',
  estimated_delivery_ar text NOT NULL DEFAULT '24 - 48 ساعة',
  is_active boolean NOT NULL DEFAULT true,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shipping_zones_tenant ON public.shipping_zones(tenant_id, is_active);

-- Enable Row Level Security
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;

-- Public/Anon can read active shipping zones for any active shop
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='shipping_zones' AND policyname='shipping_zones_read') THEN
    CREATE POLICY shipping_zones_read ON public.shipping_zones
      FOR SELECT USING (is_active AND EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = tenant_id AND t.is_active));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='shipping_zones' AND policyname='shipping_zones_admin_read') THEN
    CREATE POLICY shipping_zones_admin_read ON public.shipping_zones
      FOR SELECT TO authenticated USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='shipping_zones' AND policyname='shipping_zones_admin_write') THEN
    CREATE POLICY shipping_zones_admin_write ON public.shipping_zones
      FOR ALL TO authenticated
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END;
$$;

-- Seed default standard Tunisian shipping zones for Fashion Era if none exist
DO $$
DECLARE
  v_tenant_id uuid := '190d545e-3050-4d43-aa65-c6c7b9546919';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.shipping_zones WHERE tenant_id = v_tenant_id) THEN
    INSERT INTO public.shipping_zones (tenant_id, name, name_ar, governorates, fee_millimes, free_shipping_over_millimes, estimated_delivery, estimated_delivery_ar, position)
    VALUES
      (
        v_tenant_id,
        'Grand Tunis',
        'تونس الكبرى',
        ARRAY['Tunis', 'Ariana', 'Ben Arous', 'La Manouba'],
        7000, -- 7.000 DT
        120000, -- Gratuit dès 120 DT
        '24h - 48h',
        '24 - 48 ساعة',
        1
      ),
      (
        v_tenant_id,
        'Sahel & Sousse',
        'الساحل وسوسة',
        ARRAY['Sousse', 'Monastir', 'Mahdia'],
        7500, -- 7.500 DT
        120000,
        '24h - 48h',
        '24 - 48 ساعة',
        2
      ),
      (
        v_tenant_id,
        'Cap Bon & Nord',
        'الوطن القبلي والشمال',
        ARRAY['Nabeul', 'Bizerte', 'Zaghouan', 'Béja', 'Jendouba', 'Le Kef', 'Siliana'],
        8000, -- 8.000 DT
        150000,
        '48h - 72h',
        '48 - 72 ساعة',
        3
      ),
      (
        v_tenant_id,
        'Sfax & Centre',
        'صفاقس والوسط',
        ARRAY['Sfax', 'Kairouan', 'Sidi Bouzid'],
        8000, -- 8.000 DT
        150000,
        '48h - 72h',
        '48 - 72 ساعة',
        4
      ),
      (
        v_tenant_id,
        'Sud & Intérieur',
        'الجنوب والداخل',
        ARRAY['Gabès', 'Médenine', 'Tataouine', 'Gafsa', 'Tozeur', 'Kébili', 'Kasserine'],
        9500, -- 9.500 DT
        180000,
        '3 à 5 jours ouvrés',
        '3 إلى 5 أيام عمل',
        5
      );
  END IF;
END;
$$;

-- Update quote_order with regional shipping zone support
create or replace function public.quote_order(p_tenant uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t record; v record; promo record; it jsonb; q int; n int := 0; i int;
  lines jsonb := '[]'::jsonb; issue text; v_name text;
  tots bigint[] := '{}'; rates numeric[] := '{}';
  subtotal bigint := 0; discount bigint := 0; allocated bigint := 0; ld bigint;
  net bigint; ht bigint; tva bigint; tva_total bigint := 0;
  ship bigint; ship_ht bigint; ship_tva bigint; total bigint;
  v_code text := upper(nullif(trim(p->>'promo_code'), ''));
  v_locale text := coalesce(nullif(p->>'locale', ''), 'fr');
  v_gov text := trim(coalesce(p#>>'{shipping_address,governorate}', p->>'governorate', ''));
  v_zone record;
  v_base_ship bigint;
  v_free_over bigint;
  v_est_delivery text := '24h - 48h';
  v_zone_name text := null;
  promo_out jsonb := null; any_issue boolean := false;
begin
  select * into t from public.tenants where id = p_tenant and is_active;
  if not found then raise exception 'unknown_shop'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 50 then
    raise exception 'invalid_items';
  end if;

  v_base_ship := t.shipping_fee_millimes;
  v_free_over := t.free_shipping_over_millimes;

  -- Match active regional shipping zone by governorate if provided
  if v_gov <> '' then
    select * into v_zone from public.shipping_zones
     where tenant_id = p_tenant and is_active and v_gov = any(governorates)
     order by position, created_at limit 1;
    if found then
      v_base_ship := v_zone.fee_millimes;
      v_zone_name := case when v_locale = 'ar' then coalesce(v_zone.name_ar, v_zone.name) else v_zone.name end;
      v_est_delivery := case when v_locale = 'ar' then v_zone.estimated_delivery_ar else v_zone.estimated_delivery end;
      if v_zone.free_shipping_over_millimes is not null then
        v_free_over := v_zone.free_shipping_over_millimes;
      end if;
    end if;
  end if;

  for it in
    select jsonb_build_object('id', (e->>'variant_id')::uuid,
                              'qty', least(greatest(sum((e->>'qty')::int), 1), 100))
      from jsonb_array_elements(p->'items') e
     group by (e->>'variant_id')::uuid
     order by (e->>'variant_id')::uuid
  loop
    q := (it->>'qty')::int; issue := null; v_name := null;
    select pv.price_millimes, pv.stock, pv.track_stock, pv.options->>'label' as label,
           pr.name as pname, pr.tva_rate, pr.status, pr.images[1] as image
      into v
      from public.product_variants pv
      join public.products pr on pr.id = pv.product_id and pr.tenant_id = pv.tenant_id
     where pv.id = (it->>'id')::uuid and pv.tenant_id = p_tenant;

    if not found or v.status <> 'active' then
      issue := 'unavailable';
    else
      v_name := coalesce(v.pname->>v_locale, v.pname->>t.default_locale,
                         (select value from jsonb_each_text(v.pname) limit 1), '');
      if coalesce(v.label, '') <> '' then v_name := v_name || ' - ' || v.label; end if;
      if v.track_stock and v.stock < q then issue := 'out_of_stock'; end if;
    end if;

    lines := lines || jsonb_build_object(
      'variant_id', it->>'id', 'qty', q, 'name', v_name, 'image', case when issue = 'unavailable' then null else v.image end,
      'unit', case when issue = 'unavailable' then null else v.price_millimes end,
      'line_total', case when issue is null then v.price_millimes * q end,
      'issue', issue, 'stock', case when issue is distinct from 'unavailable' and v.track_stock then v.stock end);

    if issue is null then
      tots := tots || (v.price_millimes * q); rates := rates || v.tva_rate;
      subtotal := subtotal + v.price_millimes * q; n := n + 1;
    else
      any_issue := true;
    end if;
  end loop;

  if v_code is not null then
    select * into promo from public.promotions
     where tenant_id = p_tenant and upper(code) = v_code and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (usage_limit is null or used_count < usage_limit);
    if found then
      discount := case when promo.type = 'percent' then (subtotal * promo.value) / 100
                       else least(promo.value, subtotal) end;
      promo_out := jsonb_build_object('code', v_code, 'valid', true);
    else
      promo_out := jsonb_build_object('code', v_code, 'valid', false);
    end if;
  end if;

  for i in 1..n loop
    if discount = 0 then ld := 0;
    elsif i < n then ld := (discount * tots[i]) / subtotal;
    else ld := least(discount - allocated, tots[i]);
    end if;
    allocated := allocated + ld;
    net := tots[i] - ld;
    ht  := round(net::numeric / (1 + rates[i] / 100));
    tva := net - ht;
    tva_total := tva_total + tva;
  end loop;
  discount := allocated;

  ship := case when n = 0 then 0
               when v_free_over is not null and subtotal - discount >= v_free_over then 0
               else v_base_ship end;
  ship_ht  := round(ship::numeric / (1 + t.shipping_tva_rate / 100));
  ship_tva := ship - ship_ht;
  total    := subtotal - discount + ship;

  return jsonb_build_object(
    'lines', lines,
    'subtotal', subtotal,
    'discount', discount,
    'shipping', ship,
    'tva', tva_total + ship_tva,
    'total', total,
    'currency', t.currency,
    'shipping_fee', v_base_ship,
    'free_shipping_over', v_free_over,
    'estimated_delivery', v_est_delivery,
    'zone_name', v_zone_name,
    'governorate', v_gov,
    'promo', promo_out,
    'can_order', (n > 0 and not any_issue and (promo_out is null or (promo_out->>'valid')::boolean))
  );
end;
$$;
revoke execute on function public.quote_order(uuid, jsonb) from public, anon, authenticated;
grant  execute on function public.quote_order(uuid, jsonb) to service_role;

-- Update place_order with regional shipping zone support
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
  v_gov    text := trim(coalesce(p#>>'{shipping_address,governorate}', p->>'governorate', ''));
  v_zone   record;
  v_base_ship bigint;
  v_free_over bigint;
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

  v_base_ship := t.shipping_fee_millimes;
  v_free_over := t.free_shipping_over_millimes;

  -- Match active regional shipping zone by governorate if provided
  if v_gov <> '' then
    select * into v_zone from public.shipping_zones
     where tenant_id = p_tenant and is_active and v_gov = any(governorates)
     order by position, created_at limit 1;
    if found then
      v_base_ship := v_zone.fee_millimes;
      if v_zone.free_shipping_over_millimes is not null then
        v_free_over := v_zone.free_shipping_over_millimes;
      end if;
    end if;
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

  -- Split the discount across lines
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

    ship := case when v_free_over is not null and subtotal - discount >= v_free_over then 0
                 else v_base_ship end;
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
