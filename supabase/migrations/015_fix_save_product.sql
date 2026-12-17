-- 015_fix_save_product.sql
-- Fix relation references in save_product RPC and ensure color/image_index are preserved

create or replace function public.save_product(p_tenant uuid, p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid  uuid := nullif(p->>'id', '')::uuid;
  cid  uuid := nullif(p->>'category_id', '')::uuid;
  v    jsonb;
  vid  uuid;
  keep uuid[] := '{}';
  imgs text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))), '{}');
  opts jsonb;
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

  -- Delete unreferenced variants that are no longer kept
  delete from public.product_variants
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep))
     and id not in (select variant_id from public.order_items where variant_id is not null)
     and id not in (select variant_id from public.stock_movements where variant_id is not null)
     and id not in (select variant_id from public.purchase_order_lines where variant_id is not null)
     and id not in (select variant_id from public.goods_receipt_lines where variant_id is not null);

  -- For referenced variants that are no longer kept, set stock to 0
  update public.product_variants
     set stock = 0
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep));

  return pid;
end;
$$;
