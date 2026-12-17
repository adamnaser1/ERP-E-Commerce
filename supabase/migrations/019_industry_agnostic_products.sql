-- 019_industry_agnostic_products.sql
-- Add flexible product specifications, unit/weight pricing, and update RPCs
-- so the platform supports any shop category (fashion, beauty, electronics, food, home, etc.).

alter table public.products
  add column if not exists specs jsonb not null default '[]'::jsonb,
  add column if not exists unit_label text,
  add column if not exists weight_grams integer;

-- Update save_product RPC to persist specs, unit_label, and weight_grams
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
  p_specs jsonb := coalesce(p->'specs', '[]'::jsonb);
  p_unit text := nullif(trim(coalesce(p->>'unit_label', '')), '');
  p_weight int := nullif(p->>'weight_grams', '')::int;
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if pid is null then
    insert into public.products (tenant_id, category_id, slug, name, description, images, status, tva_rate, specs, unit_label, weight_grams)
    values (p_tenant, cid, p->>'slug', p->'name', coalesce(p->'description', '{}'::jsonb), imgs,
            (p->>'status')::public.product_status, (p->>'tva_rate')::numeric, p_specs, p_unit, p_weight)
    returning id into pid;
  else
    update public.products
       set category_id = cid, slug = p->>'slug', name = p->'name',
           description = coalesce(p->'description', '{}'::jsonb), images = imgs,
           status = (p->>'status')::public.product_status, tva_rate = (p->>'tva_rate')::numeric,
           specs = p_specs, unit_label = p_unit, weight_grams = p_weight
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
$$;

-- Update storefront_products to return unit_label as well
drop function if exists public.storefront_products(uuid, text, text, text, integer, integer);

create or replace function public.storefront_products(
  p_tenant uuid,
  p_category text,
  p_q text,
  p_sort text,
  p_limit integer,
  p_offset integer
)
returns table(
  id uuid,
  slug text,
  name jsonb,
  images text[],
  min_price bigint,
  compare_at bigint,
  in_stock boolean,
  unit_label text,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.slug, p.name, p.images,
         min(v.price_millimes),
         (array_agg(v.compare_at_millimes order by v.price_millimes))[1],
         bool_or(not v.track_stock or v.stock > 0),
         p.unit_label,
         count(*) over ()
    from public.products p
    join public.product_variants v on v.product_id = p.id and v.tenant_id = p.tenant_id
    left join public.categories c on c.id = p.category_id and c.tenant_id = p.tenant_id
   where p.tenant_id = p_tenant and p.status = 'active'
     and (p_category is null or p_category = ''
          or c.slug = p_category
          or c.parent_id = (select id from public.categories where tenant_id = p_tenant and slug = p_category))
     and (coalesce(p_q, '') = ''
          or exists (select 1 from jsonb_each_text(p.name) n where position(lower(p_q) in lower(n.value)) > 0))
   group by p.id
   order by case when p_sort = 'price_asc'  then min(v.price_millimes) end asc  nulls last,
            case when p_sort = 'price_desc' then min(v.price_millimes) end desc nulls last,
            p.created_at desc
   limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0);
$function$;
