-- =====================================================================
-- 005_storefront.sql
-- Public storefront queries + cart quote (exact totals before ordering).
-- Run after 001-004 (TEST project first).
-- =====================================================================

-- ---------- 1) Product listing for the public shop ----------
-- Runs as the CALLER (anon): RLS already limits visitors to ACTIVE products and their variants.
create or replace function public.storefront_products(
  p_tenant uuid, p_category text, p_q text, p_sort text, p_limit int, p_offset int)
returns table (id uuid, slug text, name jsonb, images text[], min_price bigint,
               compare_at bigint, in_stock boolean, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.slug, p.name, p.images,
         min(v.price_millimes),
         (array_agg(v.compare_at_millimes order by v.price_millimes))[1],     -- old price of the cheapest variant
         bool_or(not v.track_stock or v.stock > 0),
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
$$;
grant execute on function public.storefront_products(uuid, text, text, text, int, int) to anon, authenticated;

-- ---------- 2) Cart quote: same maths as place_order, but writes NOTHING ----------
-- Unavailable / out-of-stock lines are flagged (not fatal) so the cart can show them.
-- SERVER (service role) only; the shop id always comes from the request's domain.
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
  promo_out jsonb := null; any_issue boolean := false;
begin
  select * into t from public.tenants where id = p_tenant and is_active;
  if not found then raise exception 'unknown_shop'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 50 then
    raise exception 'invalid_items';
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

  -- identical discount split + VAT rounding as place_order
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
               when t.free_shipping_over_millimes is not null and subtotal - discount >= t.free_shipping_over_millimes then 0
               else t.shipping_fee_millimes end;
  ship_ht  := round(ship::numeric / (1 + t.shipping_tva_rate / 100));
  ship_tva := ship - ship_ht;
  total    := subtotal - discount + ship;

  return jsonb_build_object(
    'lines', lines, 'subtotal', subtotal, 'discount', discount, 'shipping', ship,
    'tva', tva_total + ship_tva, 'total', total, 'currency', t.currency,
    'shipping_fee', t.shipping_fee_millimes, 'free_shipping_over', t.free_shipping_over_millimes,
    'promo', promo_out,
    'can_order', (n > 0 and not any_issue and (promo_out is null or (promo_out->>'valid')::boolean)));
end;
$$;
revoke execute on function public.quote_order(uuid, jsonb) from public, anon, authenticated;
grant  execute on function public.quote_order(uuid, jsonb) to service_role;
