-- 020_milestone3_retention.sql
-- Milestone 3: Back-in-Stock Alerts, Photo Reviews, and Loyalty Points

-- ============================================================================
-- 1. Back-in-Stock Alerts
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stock_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
  contact text NOT NULL,
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'whatsapp')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'notified')),
  created_at timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_alerts_pending_unique
  ON public.stock_alerts(
    tenant_id,
    product_id,
    COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(contact)
  )
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_stock_alerts_tenant_status
  ON public.stock_alerts(tenant_id, status, created_at DESC);

ALTER TABLE public.stock_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage stock_alerts" ON public.stock_alerts;
CREATE POLICY "Staff can manage stock_alerts" ON public.stock_alerts
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on stock_alerts" ON public.stock_alerts;
CREATE POLICY "Service role full access on stock_alerts" ON public.stock_alerts
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ============================================================================
-- 2. Photo Reviews
-- ============================================================================
ALTER TABLE public.product_reviews
  ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';

-- ============================================================================
-- 3. Loyalty Points System
-- ============================================================================
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS loyalty_points int NOT NULL DEFAULT 0;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS loyalty_points_used int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_discount_millimes bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_points_earned int NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.loyalty_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  points_per_dinar int NOT NULL DEFAULT 1 CHECK (points_per_dinar >= 0 AND points_per_dinar <= 100),
  millimes_per_point bigint NOT NULL DEFAULT 50 CHECK (millimes_per_point >= 1 AND millimes_per_point <= 10000),
  min_redeem_points int NOT NULL DEFAULT 20 CHECK (min_redeem_points >= 1 AND min_redeem_points <= 10000),
  max_discount_percent int NOT NULL DEFAULT 50 CHECK (max_discount_percent >= 5 AND max_discount_percent <= 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.loyalty_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Public read loyalty_settings" ON public.loyalty_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can manage loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Staff can manage loyalty_settings" ON public.loyalty_settings
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Service role full access on loyalty_settings" ON public.loyalty_settings
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  points int NOT NULL,
  reason text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_customer
  ON public.loyalty_transactions(tenant_id, customer_id, created_at DESC);

ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage loyalty_transactions" ON public.loyalty_transactions;
CREATE POLICY "Staff can manage loyalty_transactions" ON public.loyalty_transactions
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on loyalty_transactions" ON public.loyalty_transactions;
CREATE POLICY "Service role full access on loyalty_transactions" ON public.loyalty_transactions
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ============================================================================
-- 4. Update quote_order & place_order RPCs with Loyalty Points support
-- ============================================================================
CREATE OR REPLACE FUNCTION public.quote_order(p_tenant uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t record; v record; promo record; it jsonb; q int; n int := 0; i int;
  lines jsonb := '[]'::jsonb; issue text; v_name text;
  tots bigint[] := '{}'; rates numeric[] := '{}';
  subtotal bigint := 0; promo_discount bigint := 0; loyalty_discount bigint := 0;
  discount bigint := 0; allocated bigint := 0; ld bigint;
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
  v_cust_id uuid := nullif(p->>'customer_id', '')::uuid;
  v_req_pts int := greatest(coalesce((p->>'loyalty_points')::int, 0), 0);
  v_cust_pts int := 0;
  v_ls record;
  v_l_enabled boolean := true;
  v_pts_per_dinar int := 1;
  v_millimes_per_pt bigint := 50;
  v_min_redeem int := 20;
  v_max_pct int := 50;
  v_pts_used int := 0;
  v_pts_earned int := 0;
  v_max_loyalty_disc bigint := 0;
begin
  select * into t from public.tenants where id = p_tenant and is_active;
  if not found then raise exception 'unknown_shop'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 50 then
    raise exception 'invalid_items';
  end if;

  -- Load loyalty settings (fallback to defaults if no row)
  select * into v_ls from public.loyalty_settings where tenant_id = p_tenant;
  if found then
    v_l_enabled := v_ls.enabled;
    v_pts_per_dinar := v_ls.points_per_dinar;
    v_millimes_per_pt := v_ls.millimes_per_point;
    v_min_redeem := v_ls.min_redeem_points;
    v_max_pct := v_ls.max_discount_percent;
  end if;

  v_base_ship := t.shipping_fee_millimes;
  v_free_over := t.free_shipping_over_millimes;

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
      promo_discount := case when promo.type = 'percent' then (subtotal * promo.value) / 100
                             else least(promo.value, subtotal) end;
      promo_out := jsonb_build_object('code', v_code, 'valid', true);
    else
      promo_out := jsonb_build_object('code', v_code, 'valid', false);
    end if;
  end if;

  -- Loyalty points redemption
  if v_l_enabled and v_cust_id is not null and v_req_pts > 0 and subtotal > promo_discount then
    select loyalty_points into v_cust_pts from public.customers
     where id = v_cust_id and tenant_id = p_tenant;
    if found and v_cust_pts >= v_min_redeem then
      v_pts_used := least(v_req_pts, v_cust_pts);
      v_max_loyalty_disc := ((subtotal - promo_discount) * v_max_pct) / 100;
      loyalty_discount := least(v_pts_used * v_millimes_per_pt, v_max_loyalty_disc, subtotal - promo_discount);
      v_pts_used := floor(loyalty_discount::numeric / v_millimes_per_pt)::int;
      loyalty_discount := v_pts_used * v_millimes_per_pt;
    end if;
  end if;

  discount := promo_discount + loyalty_discount;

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

  if v_l_enabled and n > 0 then
    v_pts_earned := floor(greatest(subtotal - discount, 0)::numeric / 1000)::int * v_pts_per_dinar;
  end if;

  return jsonb_build_object(
    'lines', lines,
    'subtotal', subtotal,
    'discount', discount,
    'promo_discount', promo_discount,
    'loyalty_discount', loyalty_discount,
    'loyalty_points_used', v_pts_used,
    'loyalty_points_earned', v_pts_earned,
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
$function$;

CREATE OR REPLACE FUNCTION public.place_order(p_tenant uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  subtotal bigint := 0;     promo_discount bigint := 0; loyalty_discount bigint := 0;
  discount bigint := 0;     allocated bigint := 0;  ld bigint;
  net      bigint;          ht bigint;             tva bigint;             tva_total bigint := 0;
  ship     bigint;          ship_ht bigint;        ship_tva bigint;        total bigint;
  v_code   text := upper(nullif(trim(p->>'promo_code'), ''));
  v_method text := coalesce(p->>'payment_method', 'cod');
  v_cname  text := left(trim(coalesce(p#>>'{customer,name}', '')), 120);
  v_phone  text := regexp_replace(coalesce(p#>>'{customer,phone}', ''), '[\s.-]', '', 'g');
  v_email  text := nullif(left(trim(coalesce(p#>>'{customer,email}', '')), 254), '');
  v_user_id uuid := nullif(p#>>'{customer,user_id}', '')::uuid;
  v_gov    text := trim(coalesce(p#>>'{shipping_address,governorate}', p->>'governorate', ''));
  v_zone   record;
  v_base_ship bigint;
  v_free_over bigint;
  cust     uuid; oid uuid; onum bigint;
  v_cust_pts int := 0;
  v_req_pts int := greatest(coalesce((p->>'loyalty_points')::int, 0), 0);
  v_ls record;
  v_l_enabled boolean := true;
  v_pts_per_dinar int := 1;
  v_millimes_per_pt bigint := 50;
  v_min_redeem int := 20;
  v_max_pct int := 50;
  v_pts_used int := 0;
  v_pts_earned int := 0;
  v_max_loyalty_disc bigint := 0;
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

  select * into v_ls from public.loyalty_settings where tenant_id = p_tenant;
  if found then
    v_l_enabled := v_ls.enabled;
    v_pts_per_dinar := v_ls.points_per_dinar;
    v_millimes_per_pt := v_ls.millimes_per_point;
    v_min_redeem := v_ls.min_redeem_points;
    v_max_pct := v_ls.max_discount_percent;
  end if;

  v_base_ship := t.shipping_fee_millimes;
  v_free_over := t.free_shipping_over_millimes;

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

  if v_code is not null then
    select * into promo from public.promotions
     where tenant_id = p_tenant and upper(code) = v_code and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (usage_limit is null or used_count < usage_limit)
       for update;
    if not found then raise exception 'invalid_promo'; end if;
    promo_discount := case when promo.type = 'percent' then (subtotal * promo.value) / 100
                           else least(promo.value, subtotal) end;
    update public.promotions set used_count = used_count + 1 where id = promo.id;
  end if;

  -- Customer (prefer authenticated customer id if provided, otherwise re-use by phone within shop)
  if v_user_id is not null then
    select id, loyalty_points into cust, v_cust_pts
      from public.customers
     where id = v_user_id and tenant_id = p_tenant
       for update;
  end if;

  if cust is null then
    select id, loyalty_points into cust, v_cust_pts
      from public.customers
     where tenant_id = p_tenant and phone = v_phone
     limit 1
       for update;
  end if;

  if cust is null then
    insert into public.customers (tenant_id, full_name, phone, email)
    values (p_tenant, v_cname, v_phone, v_email)
    returning id, loyalty_points into cust, v_cust_pts;
  else
    update public.customers set full_name = v_cname, email = coalesce(v_email, email) where id = cust;
  end if;

  -- Loyalty points redemption (locked customer row prevents double-spend)
  if v_l_enabled and v_req_pts > 0 and v_cust_pts >= v_min_redeem and subtotal > promo_discount then
    v_pts_used := least(v_req_pts, v_cust_pts);
    v_max_loyalty_disc := ((subtotal - promo_discount) * v_max_pct) / 100;
    loyalty_discount := least(v_pts_used * v_millimes_per_pt, v_max_loyalty_disc, subtotal - promo_discount);
    v_pts_used := floor(loyalty_discount::numeric / v_millimes_per_pt)::int;
    loyalty_discount := v_pts_used * v_millimes_per_pt;
  end if;

  discount := promo_discount + loyalty_discount;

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

    if v_l_enabled then
      v_pts_earned := floor(greatest(subtotal - discount, 0)::numeric / 1000)::int * v_pts_per_dinar;
    end if;

    insert into public.orders (tenant_id, customer_id, payment_method, payment_status, shipping_address,
                               promo_code, subtotal_millimes, discount_millimes, tva_millimes, shipping_millimes,
                               total_millimes, shipping_tva_rate, shipping_ht_millimes, shipping_tva_millimes,
                               loyalty_points_used, loyalty_discount_millimes, loyalty_points_earned)
    values (p_tenant, cust, v_method, (case when v_method = 'cod' then 'unpaid' else 'pending' end)::public.payment_status,
            p->'shipping_address', v_code, subtotal, discount, tva_total + ship_tva, ship,
            total, t.shipping_tva_rate, ship_ht, ship_tva,
            v_pts_used, loyalty_discount, v_pts_earned)
    returning id, order_number into oid, onum;

    for i in 1..n loop
      insert into public.order_items (tenant_id, order_id, variant_id, name_snapshot, unit_price_millimes,
                                      quantity, tva_rate, discount_millimes, line_ht_millimes, line_tva_millimes)
      values (p_tenant, oid, ids[i], names[i], prices[i], qtys[i], rates[i], l_disc[i], l_ht[i], l_tva[i]);
      update public.product_variants set stock = stock - qtys[i] where id = ids[i] and track_stock;
    end loop;

    -- Apply loyalty point balance updates & ledger entries
    if v_pts_used > 0 then
      update public.customers set loyalty_points = greatest(loyalty_points - v_pts_used, 0) where id = cust;
      insert into public.loyalty_transactions (tenant_id, customer_id, order_id, points, reason, note)
      values (p_tenant, cust, oid, -v_pts_used, 'order_redeemed', 'Commande #' || onum);
    end if;

    if v_pts_earned > 0 then
      update public.customers set loyalty_points = loyalty_points + v_pts_earned where id = cust;
      insert into public.loyalty_transactions (tenant_id, customer_id, order_id, points, reason, note)
      values (p_tenant, cust, oid, v_pts_earned, 'order_earned', 'Commande #' || onum);
    end if;
  end;

  return jsonb_build_object(
    'order_id', oid,
    'order_number', onum,
    'total_millimes', total,
    'loyalty_points_used', v_pts_used,
    'loyalty_points_earned', v_pts_earned
  );
end;
$function$;
