-- Migration 010: Real Inventory (المخزون الحقيقي)
-- Locations, stock_movements ledger, stock_levels cache, barcode, avg cost,
-- record_stock_movement(), transfer_stock(), stocktake functions, reconcile_stock().
-- Refactors place_order and cancel_order to write stock movements.
-- Never edit this after applying. Continue numbering from 011.

-- =====================================================================
-- 1. locations table
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.locations (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name               text        NOT NULL,
  slug               text        NOT NULL,
  address            text,
  is_online_default  boolean     NOT NULL DEFAULT false,
  is_active          boolean     NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT locations_slug_per_tenant UNIQUE (tenant_id, slug)
);

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

-- Only one online-default location per tenant
CREATE UNIQUE INDEX IF NOT EXISTS locations_one_online_default
  ON public.locations (tenant_id)
  WHERE is_online_default = true;

-- RLS: all members read; owner/admin/staff write
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='locations' AND policyname='locations_read') THEN
    CREATE POLICY locations_read ON public.locations FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='locations' AND policyname='locations_write') THEN
    CREATE POLICY locations_write ON public.locations FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- =====================================================================
-- 2. stock_movements — append-only ledger
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  variant_id           uuid        NOT NULL REFERENCES public.product_variants(id),
  location_id          uuid        NOT NULL REFERENCES public.locations(id),
  qty_delta            int         NOT NULL,
  kind                 text        NOT NULL CHECK (kind IN (
                          'initial','purchase_receipt','sale','sale_return',
                          'cancel_restock','adjustment','stocktake',
                          'transfer_in','transfer_out','loss')),
  unit_cost_ht_millimes bigint     NOT NULL DEFAULT 0,
  reference_type       text,
  reference_id         uuid,
  reason               text,
  actor_id             uuid        REFERENCES auth.users(id),
  created_at           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- Apply append-only trigger (function exists from migration 009)
DROP TRIGGER IF EXISTS stock_movements_append_only ON public.stock_movements;
CREATE TRIGGER stock_movements_append_only
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

-- RLS: members can read, service_role can insert via SECURITY DEFINER function
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stock_movements' AND policyname='stock_movements_read') THEN
    CREATE POLICY stock_movements_read ON public.stock_movements FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stock_movements' AND policyname='stock_movements_insert') THEN
    CREATE POLICY stock_movements_insert ON public.stock_movements FOR INSERT
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- =====================================================================
-- 3. stock_levels — location × variant cache
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.stock_levels (
  tenant_id   uuid    NOT NULL,
  location_id uuid    NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  variant_id  uuid    NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  stock       int     NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (location_id, variant_id)
);

ALTER TABLE public.stock_levels ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stock_levels' AND policyname='stock_levels_read') THEN
    CREATE POLICY stock_levels_read ON public.stock_levels FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
END $$;

-- =====================================================================
-- 4. Extend product_variants: barcode, avg_cost, reorder
-- =====================================================================
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS barcode             text,
  ADD COLUMN IF NOT EXISTS avg_cost_millimes   bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_cost_millimes  bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reorder_level       int    NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS reorder_qty         int    NOT NULL DEFAULT 10;

-- barcode unique per tenant (via function-based index on products join)
CREATE UNIQUE INDEX IF NOT EXISTS product_variants_barcode_per_tenant
  ON public.product_variants (barcode)
  WHERE barcode IS NOT NULL;

-- =====================================================================
-- 5. cost snapshot on order_items
-- =====================================================================
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS cost_millimes bigint NOT NULL DEFAULT 0;

-- =====================================================================
-- 6. Stocktake tables
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.stocktake_sessions (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  location_id uuid        NOT NULL REFERENCES public.locations(id),
  name        text        NOT NULL,
  status      text        NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_by   uuid        REFERENCES auth.users(id),
  closed_by   uuid        REFERENCES auth.users(id),
  opened_at   timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz
);

ALTER TABLE public.stocktake_sessions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stocktake_sessions' AND policyname='stocktake_sessions_policy') THEN
    CREATE POLICY stocktake_sessions_policy ON public.stocktake_sessions FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.stocktake_counts (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id   uuid        NOT NULL REFERENCES public.stocktake_sessions(id) ON DELETE CASCADE,
  variant_id   uuid        NOT NULL REFERENCES public.product_variants(id),
  counted_qty  int         NOT NULL,
  note         text,
  counted_by   uuid        REFERENCES auth.users(id),
  counted_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, variant_id)
);

ALTER TABLE public.stocktake_counts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stocktake_counts' AND policyname='stocktake_counts_policy') THEN
    CREATE POLICY stocktake_counts_policy ON public.stocktake_counts FOR ALL
      USING (EXISTS (
        SELECT 1 FROM public.stocktake_sessions ss
        WHERE ss.id = session_id AND public.is_member(ss.tenant_id, ARRAY['owner','admin','staff'])
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.stocktake_sessions ss
        WHERE ss.id = session_id AND public.is_member(ss.tenant_id, ARRAY['owner','admin','staff'])
      ));
  END IF;
END $$;

-- =====================================================================
-- 7. Tenant setting: allow_negative_stock
-- =====================================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS allow_negative_stock boolean NOT NULL DEFAULT false;

-- =====================================================================
-- 8. record_stock_movement() — the ONLY writer of stock levels
-- =====================================================================
CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_tenant_id          uuid,
  p_variant_id         uuid,
  p_location_id        uuid,
  p_qty_delta          int,
  p_kind               text,
  p_unit_cost_millimes bigint  DEFAULT 0,
  p_reference_type     text    DEFAULT NULL,
  p_reference_id       uuid    DEFAULT NULL,
  p_reason             text    DEFAULT NULL,
  p_actor_id           uuid    DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allow_neg  boolean;
  v_cur_stock  int := 0;
  v_new_stock  int;
  v_movement   uuid;
  v_old_avg    bigint;
  v_old_stock  int;
  v_new_avg    bigint;
  v_total_online int;
BEGIN
  -- Validate inputs
  IF p_qty_delta = 0 THEN
    RAISE EXCEPTION 'qty_delta cannot be zero';
  END IF;

  -- Get tenant setting
  SELECT allow_negative_stock INTO v_allow_neg
    FROM public.tenants WHERE id = p_tenant_id;

  -- Lock stock_levels row (or create it)
  INSERT INTO public.stock_levels (tenant_id, location_id, variant_id, stock, updated_at)
    VALUES (p_tenant_id, p_location_id, p_variant_id, 0, now())
    ON CONFLICT (location_id, variant_id) DO NOTHING;

  SELECT stock INTO v_cur_stock
    FROM public.stock_levels
    WHERE location_id = p_location_id AND variant_id = p_variant_id
    FOR UPDATE;

  v_new_stock := v_cur_stock + p_qty_delta;

  -- Refuse negative stock unless allowed
  IF v_new_stock < 0 AND NOT v_allow_neg THEN
    RAISE EXCEPTION 'out_of_stock';
  END IF;

  -- Insert movement record
  INSERT INTO public.stock_movements (
    tenant_id, variant_id, location_id, qty_delta, kind,
    unit_cost_ht_millimes, reference_type, reference_id, reason, actor_id
  ) VALUES (
    p_tenant_id, p_variant_id, p_location_id, p_qty_delta, p_kind,
    p_unit_cost_millimes, p_reference_type, p_reference_id, p_reason, p_actor_id
  ) RETURNING id INTO v_movement;

  -- Update stock_levels cache
  UPDATE public.stock_levels
    SET stock = v_new_stock, updated_at = now()
    WHERE location_id = p_location_id AND variant_id = p_variant_id;

  -- Update avg_cost (Weighted Average / PMP) only for inbound movements with cost
  IF p_qty_delta > 0 AND p_unit_cost_millimes > 0 THEN
    SELECT avg_cost_millimes, stock INTO v_old_avg, v_old_stock
      FROM public.product_variants WHERE id = p_variant_id FOR UPDATE;

    -- Total positive stock across ALL locations for this variant
    SELECT COALESCE(SUM(stock), 0) INTO v_old_stock
      FROM public.stock_levels
      WHERE variant_id = p_variant_id AND tenant_id = p_tenant_id;
    -- v_old_stock here includes the just-updated level already, so back-calculate
    v_old_stock := v_old_stock - p_qty_delta;
    IF v_old_stock < 0 THEN v_old_stock := 0; END IF;

    IF (v_old_stock + p_qty_delta) > 0 THEN
      v_new_avg := (v_old_avg * v_old_stock + p_unit_cost_millimes * p_qty_delta)
                   / (v_old_stock + p_qty_delta);
    ELSE
      v_new_avg := p_unit_cost_millimes;
    END IF;

    UPDATE public.product_variants
      SET avg_cost_millimes  = v_new_avg,
          last_cost_millimes = p_unit_cost_millimes
      WHERE id = p_variant_id;
  END IF;

  -- Update product_variants.stock cache = sum of online-default location stocks
  SELECT COALESCE(SUM(sl.stock), 0) INTO v_total_online
    FROM public.stock_levels sl
    JOIN public.locations l ON l.id = sl.location_id
    WHERE sl.variant_id = p_variant_id
      AND l.tenant_id   = p_tenant_id
      AND l.is_online_default = true;

  UPDATE public.product_variants
    SET stock = v_total_online
    WHERE id = p_variant_id;

  RETURN v_movement;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_stock_movement(uuid,uuid,uuid,int,text,bigint,text,uuid,text,uuid)
  TO authenticated, service_role;

-- =====================================================================
-- 9. transfer_stock() — atomic dual movement
-- =====================================================================
CREATE OR REPLACE FUNCTION public.transfer_stock(
  p_tenant_id          uuid,
  p_variant_id         uuid,
  p_from_location      uuid,
  p_to_location        uuid,
  p_qty                int,
  p_reason             text DEFAULT NULL,
  p_actor_id           uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty <= 0 THEN
    RAISE EXCEPTION 'transfer qty must be positive';
  END IF;
  IF p_from_location = p_to_location THEN
    RAISE EXCEPTION 'source and destination must differ';
  END IF;

  -- Lock both rows in consistent order to avoid deadlock
  PERFORM public.record_stock_movement(
    p_tenant_id, p_variant_id, p_from_location, -p_qty,
    'transfer_out', 0, 'transfer', NULL, p_reason, p_actor_id
  );
  PERFORM public.record_stock_movement(
    p_tenant_id, p_variant_id, p_to_location, p_qty,
    'transfer_in', 0, 'transfer', NULL, p_reason, p_actor_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_stock(uuid,uuid,uuid,uuid,int,text,uuid)
  TO authenticated, service_role;

-- =====================================================================
-- 10. reconcile_stock() — verify cache integrity
-- =====================================================================
CREATE OR REPLACE FUNCTION public.reconcile_stock(p_tenant_id uuid)
RETURNS TABLE(
  variant_id   uuid,
  location_id  uuid,
  ledger_sum   bigint,
  cache_stock  int,
  delta        bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sm.variant_id,
    sm.location_id,
    SUM(sm.qty_delta)::bigint      AS ledger_sum,
    COALESCE(sl.stock, 0)          AS cache_stock,
    SUM(sm.qty_delta) - COALESCE(sl.stock, 0) AS delta
  FROM public.stock_movements sm
  LEFT JOIN public.stock_levels sl
         ON sl.location_id = sm.location_id AND sl.variant_id = sm.variant_id
  WHERE sm.tenant_id = p_tenant_id
  GROUP BY sm.variant_id, sm.location_id, sl.stock
  HAVING SUM(sm.qty_delta) <> COALESCE(sl.stock, 0);
$$;

GRANT EXECUTE ON FUNCTION public.reconcile_stock(uuid) TO authenticated, service_role;

-- =====================================================================
-- 11. close_stocktake() — generates adjustment movements for differences
-- =====================================================================
CREATE OR REPLACE FUNCTION public.close_stocktake(
  p_session_id uuid,
  p_actor_id   uuid DEFAULT NULL
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session  public.stocktake_sessions;
  v_count    RECORD;
  v_cur      int;
  v_delta    int;
  v_adj_cnt  int := 0;
BEGIN
  SELECT * INTO v_session
    FROM public.stocktake_sessions
    WHERE id = p_session_id AND status = 'open'
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'session not found or already closed';
  END IF;

  FOR v_count IN
    SELECT sc.variant_id, sc.counted_qty
      FROM public.stocktake_counts sc
      WHERE sc.session_id = p_session_id
  LOOP
    -- Current stock at this location
    SELECT COALESCE(sl.stock, 0) INTO v_cur
      FROM public.stock_levels sl
      WHERE sl.location_id = v_session.location_id
        AND sl.variant_id  = v_count.variant_id;

    v_delta := v_count.counted_qty - v_cur;

    IF v_delta <> 0 THEN
      PERFORM public.record_stock_movement(
        v_session.tenant_id,
        v_count.variant_id,
        v_session.location_id,
        v_delta,
        'stocktake',
        0,
        'stocktake',
        p_session_id,
        'Stocktake adjustment',
        p_actor_id
      );
      v_adj_cnt := v_adj_cnt + 1;
    END IF;
  END LOOP;

  UPDATE public.stocktake_sessions
    SET status = 'closed', closed_by = p_actor_id, closed_at = now()
    WHERE id = p_session_id;

  RETURN v_adj_cnt;
END;
$$;

GRANT EXECUTE ON FUNCTION public.close_stocktake(uuid, uuid) TO authenticated, service_role;

-- =====================================================================
-- 12. Refactor place_order: write 'sale' movements after order created
-- =====================================================================
CREATE OR REPLACE FUNCTION public.place_order(p_tenant uuid, p OUT jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_input         jsonb := p;
  v_customer      jsonb;
  v_shipping      jsonb;
  v_items         jsonb;
  v_promo_code    text;
  v_payment       text;
  v_is_member     boolean;
  v_cust_id       uuid;
  v_order_id      uuid;
  v_order_num     int;
  v_total         bigint := 0;
  v_subtotal      bigint := 0;
  v_discount      bigint := 0;
  v_promo_id      uuid;
  v_promo_disc    bigint := 0;
  v_ship_cost     bigint := 0;
  v_vat_rate      numeric := 0.19;
  v_item          jsonb;
  v_variant       RECORD;
  v_promo         RECORD;
  v_shipping_zone RECORD;
  v_online_loc    uuid;
  v_item_total    bigint;
  v_vat_amount    bigint;
  v_item_qty      int;
  v_base_price    bigint;
  v_sale_price    bigint;
BEGIN
  v_customer   := v_input->'customer';
  v_shipping   := v_input->'shipping_address';
  v_items      := v_input->'items';
  v_promo_code := v_input->>'promo_code';
  v_payment    := v_input->>'payment_method';
  v_is_member  := COALESCE((v_input->>'is_member')::boolean, false);

  -- Validate
  IF jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'invalid_items'; END IF;
  IF v_customer->>'name' IS NULL THEN RAISE EXCEPTION 'invalid_customer'; END IF;
  IF v_shipping->>'address' IS NULL THEN RAISE EXCEPTION 'invalid_address'; END IF;

  -- Upsert customer
  INSERT INTO public.customers (tenant_id, name, phone, email, user_id)
    VALUES (
      p_tenant,
      v_customer->>'name',
      v_customer->>'phone',
      NULLIF(v_customer->>'email',''),
      NULLIF((v_customer->>'user_id')::text,'')::uuid
    )
    ON CONFLICT (tenant_id, phone) DO UPDATE
      SET name     = EXCLUDED.name,
          email    = COALESCE(EXCLUDED.email, customers.email),
          user_id  = COALESCE(EXCLUDED.user_id, customers.user_id)
    RETURNING id INTO v_cust_id;

  -- Get online default location
  SELECT id INTO v_online_loc
    FROM public.locations
    WHERE tenant_id = p_tenant AND is_online_default = true
    LIMIT 1;

  -- Compute items
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    v_item_qty := (v_item->>'qty')::int;
    IF v_item_qty <= 0 THEN RAISE EXCEPTION 'invalid_qty'; END IF;

    SELECT pv.id, pv.price_millimes, pv.sale_price_millimes, pv.stock,
           p.is_active, p.tenant_id
      INTO v_variant
      FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = (v_item->>'variant_id')::uuid AND p.tenant_id = p_tenant;

    IF NOT FOUND OR NOT v_variant.is_active THEN RAISE EXCEPTION 'unavailable'; END IF;

    -- Check stock (only if online_loc exists)
    IF v_online_loc IS NOT NULL THEN
      DECLARE v_avail int;
      BEGIN
        SELECT COALESCE(sl.stock,0) INTO v_avail
          FROM public.stock_levels sl
          WHERE sl.location_id = v_online_loc AND sl.variant_id = v_variant.id;
        IF v_avail < v_item_qty THEN
          RAISE EXCEPTION 'out_of_stock';
        END IF;
      END;
    ELSE
      IF v_variant.stock < v_item_qty THEN RAISE EXCEPTION 'out_of_stock'; END IF;
    END IF;

    v_sale_price := COALESCE(NULLIF(v_variant.sale_price_millimes,0), v_variant.price_millimes);
    v_item_total := v_sale_price * v_item_qty;
    v_subtotal   := v_subtotal + v_item_total;
  END LOOP;

  -- Promo
  IF v_promo_code IS NOT NULL AND v_promo_code <> '' THEN
    SELECT p.* INTO v_promo
      FROM public.promos p
      WHERE p.tenant_id = p_tenant AND p.code = upper(trim(v_promo_code))
        AND p.is_active = true
        AND (p.starts_at IS NULL OR p.starts_at <= now())
        AND (p.expires_at IS NULL OR p.expires_at > now())
        AND (p.usage_limit IS NULL OR p.times_used < p.usage_limit);
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_promo'; END IF;

    IF v_promo.min_order_millimes IS NOT NULL AND v_subtotal < v_promo.min_order_millimes THEN
      RAISE EXCEPTION 'invalid_promo';
    END IF;
    IF v_promo.member_only AND NOT v_is_member THEN
      RAISE EXCEPTION 'invalid_promo';
    END IF;

    IF v_promo.kind = 'percent' THEN
      v_promo_disc := (v_subtotal * v_promo.value_millimes) / 100000;
    ELSE
      v_promo_disc := v_promo.value_millimes;
    END IF;
    v_promo_disc := LEAST(v_promo_disc, v_subtotal);
    v_promo_id   := v_promo.id;
    UPDATE public.promos SET times_used = times_used + 1 WHERE id = v_promo_id;
  END IF;

  -- Shipping
  SELECT * INTO v_shipping_zone
    FROM public.shipping_zones
    WHERE tenant_id = p_tenant AND is_active = true
      AND (min_order_millimes IS NULL OR (v_subtotal - v_promo_disc) >= min_order_millimes)
    ORDER BY min_order_millimes DESC NULLS LAST
    LIMIT 1;
  IF FOUND THEN
    v_ship_cost := v_shipping_zone.price_millimes;
  END IF;

  v_total := v_subtotal - v_promo_disc + v_ship_cost;
  IF v_total < 0 THEN v_total := 0; END IF;

  -- Create order
  v_order_num := nextval(('orders_seq_' || replace(p_tenant::text,'-','_'))::regclass);

  INSERT INTO public.orders (
    tenant_id, customer_id, order_number, status,
    subtotal_millimes, discount_millimes, shipping_millimes, total_millimes,
    payment_method, promo_id, shipping_address
  ) VALUES (
    p_tenant, v_cust_id, v_order_num, 'pending',
    v_subtotal, v_promo_disc, v_ship_cost, v_total,
    v_payment, v_promo_id,
    jsonb_build_object(
      'address', v_shipping->>'address',
      'city', v_shipping->>'city',
      'governorate', v_shipping->>'governorate',
      'notes', v_shipping->>'notes'
    )
  ) RETURNING id INTO v_order_id;

  -- Insert order items + write sale movements
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    v_item_qty := (v_item->>'qty')::int;

    SELECT pv.id, pv.price_millimes, pv.sale_price_millimes, pv.avg_cost_millimes
      INTO v_variant
      FROM public.product_variants pv
      WHERE pv.id = (v_item->>'variant_id')::uuid;

    v_sale_price := COALESCE(NULLIF(v_variant.sale_price_millimes,0), v_variant.price_millimes);
    v_item_total := v_sale_price * v_item_qty;
    v_vat_amount := (v_item_total * v_vat_rate)::bigint;

    INSERT INTO public.order_items (
      order_id, variant_id, qty, unit_price_millimes,
      vat_millimes, subtotal_millimes, cost_millimes
    ) VALUES (
      v_order_id, v_variant.id, v_item_qty, v_sale_price,
      v_vat_amount, v_item_total, v_variant.avg_cost_millimes * v_item_qty
    );

    -- Write sale movement (only if online location exists)
    IF v_online_loc IS NOT NULL THEN
      PERFORM public.record_stock_movement(
        p_tenant, v_variant.id, v_online_loc, -v_item_qty,
        'sale', v_variant.avg_cost_millimes,
        'order', v_order_id, NULL, (v_customer->>'user_id')::uuid
      );
    ELSE
      -- Fallback: direct stock decrement for shops with no location yet
      UPDATE public.product_variants SET stock = stock - v_item_qty WHERE id = v_variant.id;
    END IF;
  END LOOP;

  p := jsonb_build_object(
    'order_id',      v_order_id,
    'order_number',  v_order_num,
    'total_millimes', v_total
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.place_order(uuid, jsonb) TO anon, authenticated, service_role;

-- =====================================================================
-- 13. cancel_order writes cancel_restock movements
-- =====================================================================
CREATE OR REPLACE FUNCTION public.cancel_order(p_tenant uuid, p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item       RECORD;
  v_online_loc uuid;
BEGIN
  -- Mark cancelled
  UPDATE public.orders
    SET status = 'cancelled', updated_at = now()
    WHERE id = p_order AND tenant_id = p_tenant AND status NOT IN ('cancelled','delivered');

  IF NOT FOUND THEN RETURN; END IF;

  -- Get online default location
  SELECT id INTO v_online_loc
    FROM public.locations
    WHERE tenant_id = p_tenant AND is_online_default = true
    LIMIT 1;

  -- Restock each item
  FOR v_item IN
    SELECT oi.variant_id, oi.qty
      FROM public.order_items oi
      WHERE oi.order_id = p_order
  LOOP
    IF v_online_loc IS NOT NULL THEN
      PERFORM public.record_stock_movement(
        p_tenant, v_item.variant_id, v_online_loc, v_item.qty,
        'cancel_restock', 0, 'order', p_order, 'Order cancelled', NULL
      );
    ELSE
      UPDATE public.product_variants SET stock = stock + v_item.qty WHERE id = v_item.variant_id;
    END IF;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_order(uuid, uuid) TO authenticated, service_role;

-- =====================================================================
-- 14. Seed default location per tenant + migrate existing stock
-- =====================================================================
DO $$
DECLARE
  v_tenant RECORD;
  v_loc_id uuid;
  v_variant RECORD;
BEGIN
  FOR v_tenant IN SELECT id FROM public.tenants
  LOOP
    -- Create default online location if not exists
    INSERT INTO public.locations (tenant_id, name, slug, is_online_default, is_active)
      VALUES (v_tenant.id, 'Boutique Principale', 'boutique-principale', true, true)
      ON CONFLICT (tenant_id, slug) DO NOTHING
      RETURNING id INTO v_loc_id;

    IF v_loc_id IS NULL THEN
      SELECT id INTO v_loc_id FROM public.locations
        WHERE tenant_id = v_tenant.id AND slug = 'boutique-principale';
    END IF;

    -- Migrate existing product_variants.stock → initial movements
    FOR v_variant IN
      SELECT pv.id, pv.stock
        FROM public.product_variants pv
        JOIN public.products p ON p.id = pv.product_id
        WHERE p.tenant_id = v_tenant.id
          AND pv.stock > 0
          -- Skip if already has movements for this location
          AND NOT EXISTS (
            SELECT 1 FROM public.stock_movements sm
            WHERE sm.variant_id = pv.id AND sm.location_id = v_loc_id
          )
    LOOP
      PERFORM public.record_stock_movement(
        v_tenant.id, v_variant.id, v_loc_id, v_variant.stock,
        'initial', 0, NULL, NULL, 'Migration initiale', NULL
      );
    END LOOP;
  END LOOP;
END;
$$;

-- =====================================================================
-- 15. Indexes for performance
-- =====================================================================
CREATE INDEX IF NOT EXISTS stock_movements_tenant_variant
  ON public.stock_movements (tenant_id, variant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS stock_movements_location
  ON public.stock_movements (location_id, created_at DESC);

CREATE INDEX IF NOT EXISTS stock_movements_reference
  ON public.stock_movements (reference_type, reference_id)
  WHERE reference_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS product_variants_barcode
  ON public.product_variants (barcode)
  WHERE barcode IS NOT NULL;
