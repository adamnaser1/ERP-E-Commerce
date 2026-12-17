-- 022_sync_stock_levels_on_save.sql
-- Keep stock_levels synchronized with product_variants.stock when saving products
-- and backfill any missing/drifted stock_levels for the default online/POS location.

-- 1. Backfill missing or lower stock_levels for each tenant's default location
INSERT INTO public.stock_levels (tenant_id, location_id, variant_id, stock, updated_at)
SELECT pv.tenant_id, l.id, pv.id, GREATEST(pv.stock, 0), now()
FROM public.product_variants pv
JOIN public.locations l
  ON l.tenant_id = pv.tenant_id
 AND l.is_online_default = true
ON CONFLICT (location_id, variant_id) DO UPDATE
  SET stock = GREATEST(public.stock_levels.stock, EXCLUDED.stock),
      updated_at = now()
  WHERE public.stock_levels.stock <> EXCLUDED.stock;

-- 2. Update record_stock_movement to seed from product_variants.stock if no stock_levels row existed
CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_tenant_id uuid,
  p_variant_id uuid,
  p_location_id uuid,
  p_qty_delta integer,
  p_kind text,
  p_unit_cost_millimes bigint DEFAULT 0,
  p_reference_type text DEFAULT NULL::text,
  p_reference_id uuid DEFAULT NULL::uuid,
  p_reason text DEFAULT NULL::text,
  p_actor_id uuid DEFAULT NULL::uuid
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_allow_neg    boolean;
  v_is_default   boolean := false;
  v_seed_stock   int := 0;
  v_cur_stock    int := 0;
  v_new_stock    int;
  v_movement     uuid;
  v_old_avg      bigint;
  v_old_stock    int;
  v_new_avg      bigint;
  v_total_online int;
BEGIN
  IF p_qty_delta = 0 THEN
    RAISE EXCEPTION 'qty_delta cannot be zero';
  END IF;

  SELECT allow_negative_stock INTO v_allow_neg
    FROM public.tenants WHERE id = p_tenant_id;

  SELECT COALESCE(is_online_default, false) INTO v_is_default
    FROM public.locations WHERE id = p_location_id AND tenant_id = p_tenant_id;

  IF v_is_default THEN
    SELECT GREATEST(COALESCE(stock, 0), 0) INTO v_seed_stock
      FROM public.product_variants WHERE id = p_variant_id AND tenant_id = p_tenant_id;
  END IF;

  INSERT INTO public.stock_levels (tenant_id, location_id, variant_id, stock, updated_at)
    VALUES (p_tenant_id, p_location_id, p_variant_id, COALESCE(v_seed_stock, 0), now())
    ON CONFLICT (location_id, variant_id) DO NOTHING;

  SELECT stock INTO v_cur_stock
    FROM public.stock_levels
    WHERE location_id = p_location_id AND variant_id = p_variant_id
    FOR UPDATE;

  v_new_stock := v_cur_stock + p_qty_delta;

  IF v_new_stock < 0 AND NOT COALESCE(v_allow_neg, false) THEN
    RAISE EXCEPTION 'out_of_stock';
  END IF;

  INSERT INTO public.stock_movements (
    tenant_id, variant_id, location_id, qty_delta, kind,
    unit_cost_ht_millimes, reference_type, reference_id, reason, actor_id
  ) VALUES (
    p_tenant_id, p_variant_id, p_location_id, p_qty_delta, p_kind,
    p_unit_cost_millimes, p_reference_type, p_reference_id, p_reason, p_actor_id
  ) RETURNING id INTO v_movement;

  UPDATE public.stock_levels
    SET stock = v_new_stock, updated_at = now()
    WHERE location_id = p_location_id AND variant_id = p_variant_id;

  IF p_qty_delta > 0 AND p_unit_cost_millimes > 0 THEN
    SELECT avg_cost_millimes INTO v_old_avg
      FROM public.product_variants WHERE id = p_variant_id FOR UPDATE;

    SELECT COALESCE(SUM(GREATEST(stock,0)), 0) INTO v_old_stock
      FROM public.stock_levels
      WHERE variant_id = p_variant_id AND tenant_id = p_tenant_id;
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
$function$;

-- 3. Update save_product so saving variants also updates stock_levels on the default location
CREATE OR REPLACE FUNCTION public.save_product(p_tenant uuid, p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  pid  uuid := nullif(p->>'id', '')::uuid;
  cid  uuid := nullif(p->>'category_id', '')::uuid;
  v    jsonb;
  vid  uuid;
  keep uuid[] := '{}';
  imgs text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))), '{}');
  opts jsonb;
  p_specs jsonb := coalesce(p->'specs', '[]'::jsonb);
  p_unit text := nullif(trim(coalesce(p->>'unit_label', '')), '');
  p_weight int := nullif(p->>'weight_grams', '')::int;
  p_expires date := nullif(trim(coalesce(p->>'expires_at', '')), '')::date;
  p_seo_title jsonb := coalesce(p->'seo_title', '{}'::jsonb);
  p_seo_desc jsonb := coalesce(p->'seo_description', '{}'::jsonb);
  p_og_image text := nullif(trim(coalesce(p->>'og_image', '')), '');
  v_default_loc uuid;
  v_stock int;
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select id into v_default_loc
    from public.locations
   where tenant_id = p_tenant and is_online_default = true
   order by created_at asc
   limit 1;

  if pid is null then
    insert into public.products (
      tenant_id, category_id, slug, name, description, images, status, tva_rate,
      specs, unit_label, weight_grams, expires_at, seo_title, seo_description, og_image
    )
    values (
      p_tenant, cid, p->>'slug', p->'name', coalesce(p->'description', '{}'::jsonb), imgs,
      (p->>'status')::public.product_status, (p->>'tva_rate')::numeric,
      p_specs, p_unit, p_weight, p_expires, p_seo_title, p_seo_desc, p_og_image
    )
    returning id into pid;
  else
    update public.products
       set category_id = cid, slug = p->>'slug', name = p->'name',
           description = coalesce(p->'description', '{}'::jsonb), images = imgs,
           status = (p->>'status')::public.product_status, tva_rate = (p->>'tva_rate')::numeric,
           specs = p_specs, unit_label = p_unit, weight_grams = p_weight,
           expires_at = p_expires, seo_title = p_seo_title, seo_description = p_seo_desc,
           og_image = p_og_image
     where id = pid and tenant_id = p_tenant;
    if not found then raise exception 'product not found' using errcode = 'P0002'; end if;
  end if;

  for v in select * from jsonb_array_elements(coalesce(p->'variants', '[]'::jsonb)) loop
    vid := nullif(v->>'id', '')::uuid;
    v_stock := greatest(coalesce((v->>'stock')::int, 0), 0);
    opts := jsonb_build_object(
      'label', coalesce(v->>'label', ''),
      'color', nullif(v->>'color', ''),
      'image_index', nullif(v->>'image_index', '')::int
    );
    if v ? 'options' and jsonb_typeof(v->'options') = 'object' then
      opts := (v->'options') || opts;
    end if;

    if vid is null then
      insert into public.product_variants (tenant_id, product_id, sku, options, price_millimes, compare_at_millimes, stock)
      values (p_tenant, pid, nullif(v->>'sku', ''), opts,
              (v->>'price_millimes')::bigint, nullif(v->>'compare_at_millimes', '')::bigint, v_stock)
      returning id into vid;
    else
      update public.product_variants
         set sku = nullif(v->>'sku', ''), options = opts,
             price_millimes = (v->>'price_millimes')::bigint,
             compare_at_millimes = nullif(v->>'compare_at_millimes', '')::bigint,
             stock = v_stock
       where id = vid and product_id = pid and tenant_id = p_tenant;
      if not found then raise exception 'variant not found' using errcode = 'P0002'; end if;
    end if;

    if v_default_loc is not null then
      insert into public.stock_levels (tenant_id, location_id, variant_id, stock, updated_at)
      values (p_tenant, v_default_loc, vid, v_stock, now())
      on conflict (location_id, variant_id) do update
        set stock = excluded.stock,
            updated_at = now();
    end if;

    keep := keep || vid;
  end loop;

  delete from public.product_variants
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep))
     and id not in (select variant_id from public.order_items where variant_id is not null)
     and id not in (select variant_id from public.stock_movements where variant_id is not null)
     and id not in (select variant_id from public.purchase_order_lines where variant_id is not null)
     and id not in (select variant_id from public.goods_receipt_lines where variant_id is not null);

  update public.product_variants
     set stock = 0
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep));

  return pid;
end;
$function$;
