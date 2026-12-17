-- 021_milestone4_operations.sql
-- Milestone 4: Abandoned Cart Recovery, Product Expiry Alerts, and Storefront SEO

-- 1. Abandoned Carts
CREATE TABLE IF NOT EXISTS public.abandoned_carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_key text NOT NULL,
  customer_name text,
  customer_phone text,
  customer_email text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal_millimes bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'abandoned' CHECK (status IN ('abandoned', 'reminded', 'recovered')),
  reminded_at timestamptz,
  recovered_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_abandoned_carts_active_session
  ON public.abandoned_carts(tenant_id, session_key)
  WHERE status <> 'recovered';

CREATE INDEX IF NOT EXISTS idx_abandoned_carts_tenant_status
  ON public.abandoned_carts(tenant_id, status, updated_at DESC);

ALTER TABLE public.abandoned_carts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage abandoned_carts" ON public.abandoned_carts;
CREATE POLICY "Staff can manage abandoned_carts" ON public.abandoned_carts
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on abandoned_carts" ON public.abandoned_carts;
CREATE POLICY "Service role full access on abandoned_carts" ON public.abandoned_carts
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 2. Expiry Date + SEO Fields on Products & Categories
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS expires_at date,
  ADD COLUMN IF NOT EXISTS seo_title jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_description jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS og_image text;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS seo_title jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_description jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 3. Update save_product RPC to persist expires_at, seo_title, seo_description, og_image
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
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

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
              (v->>'price_millimes')::bigint, nullif(v->>'compare_at_millimes', '')::bigint, (v->>'stock')::int)
      returning id into vid;
    else
      update public.product_variants
         set sku = nullif(v->>'sku', ''), options = opts,
             price_millimes = (v->>'price_millimes')::bigint,
             compare_at_millimes = nullif(v->>'compare_at_millimes', '')::bigint,
             stock = (v->>'stock')::int
       where id = vid and product_id = pid and tenant_id = p_tenant;
      if not found then raise exception 'variant not found' using errcode = 'P0002'; end if;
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
