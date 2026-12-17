-- =====================================================================
-- 002_admin_storage_mfa.sql
-- 1) Admin writes REQUIRE MFA (aal2) at the database level
-- 2) Product image storage (tenant-scoped folders)
-- 3) Atomic save_product() function (runs with the CALLER's permissions, so RLS applies)
-- Run after 001, in your TEST project first.
-- =====================================================================

-- ---------- 1) MFA enforced in RLS ----------
-- RESTRICTIVE policies are AND-ed with the existing ones: even a stolen password
-- (aal1 session) cannot change data. Catalog tables: writes only, because logged-in
-- shoppers (also "authenticated") must still be able to READ products.
do $$
declare t text; c text;
begin
  foreach t in array array['categories','products','product_variants'] loop
    foreach c in array array['insert','update','delete'] loop
      execute format(
        'create policy %I on public.%I as restrictive for %s to authenticated
           %s ((select auth.jwt()->>''aal'') = ''aal2'')',
        'require_mfa_' || c, t, c,
        case c when 'insert' then 'with check' else 'using' end);
    end loop;
  end loop;

  -- Staff-only tables: everything requires aal2.
  foreach t in array array['promotions','customers','orders','order_items','payments',
                           'audit_log','tenant_members','tenant_themes','tenant_features'] loop
    execute format(
      'create policy require_mfa_all on public.%I as restrictive for all to authenticated
         using ((select auth.jwt()->>''aal'') = ''aal2'')', t);
  end loop;
end $$;

-- ---------- 2) Storage: product images ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])   -- no SVG (XSS risk)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public bucket = anyone can VIEW files by URL. Only tenant owners/admins (with MFA)
-- can upload/replace/delete, and only inside their own tenant's folder: <tenant_id>/<file>
create policy "tenant admins upload images" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (select auth.jwt()->>'aal') = 'aal2'
    and public.is_member(((storage.foldername(name))[1])::uuid, array['owner','admin']::public.member_role[])
  );
create policy "tenant admins update images" on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (select auth.jwt()->>'aal') = 'aal2'
    and public.is_member(((storage.foldername(name))[1])::uuid, array['owner','admin']::public.member_role[])
  );
create policy "tenant admins delete images" on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (select auth.jwt()->>'aal') = 'aal2'
    and public.is_member(((storage.foldername(name))[1])::uuid, array['owner','admin']::public.member_role[])
  );

-- ---------- 3) Atomic product save (product + variants in ONE transaction) ----------
create or replace function public.save_product(p_tenant uuid, p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid  uuid := nullif(p->>'id', '')::uuid;
  v    jsonb;
  vid  uuid;
  keep uuid[] := '{}';
  imgs text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))), '{}');
begin
  if not public.is_member(p_tenant, array['owner','admin']::public.member_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if pid is null then
    insert into public.products (tenant_id, slug, name, description, images, status, tva_rate)
    values (p_tenant, p->>'slug', p->'name', coalesce(p->'description', '{}'::jsonb), imgs,
            (p->>'status')::public.product_status, (p->>'tva_rate')::numeric)
    returning id into pid;
  else
    update public.products
       set slug = p->>'slug', name = p->'name', description = coalesce(p->'description', '{}'::jsonb),
           images = imgs, status = (p->>'status')::public.product_status, tva_rate = (p->>'tva_rate')::numeric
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

  -- Variants removed in the form. (order_items keep their snapshot; their variant_id becomes null.)
  delete from public.product_variants
   where product_id = pid and tenant_id = p_tenant and not (id = any (keep));

  return pid;
end;
$$;

revoke execute on function public.save_product(uuid, jsonb) from public, anon;
grant  execute on function public.save_product(uuid, jsonb) to authenticated;
