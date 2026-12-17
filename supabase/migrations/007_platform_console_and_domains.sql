-- Migration 007: Platform console, multi-domain support, onboarding
-- Never edit this after applying. Continue numbering from 008.

-- =====================================================================
-- 1. Promote Adam's admin account to platform_admins
-- =====================================================================
INSERT INTO public.platform_admins (user_id)
VALUES ('0916a310-383d-4a29-9ee6-4c5aea6d2638')
ON CONFLICT DO NOTHING;

-- =====================================================================
-- 2. tenant_domains: multiple verified custom domains per shop
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.tenant_domains (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  domain           text        NOT NULL,
  is_verified      boolean     NOT NULL DEFAULT false,
  verification_token text      NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_domains_domain_unique UNIQUE (domain),
  CONSTRAINT tenant_domains_domain_valid CHECK (
    domain ~ '^[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?)+$'
    AND domain NOT LIKE '%localhost%'
    AND length(domain) <= 253
  )
);

CREATE INDEX IF NOT EXISTS idx_tenant_domains_lookup
  ON public.tenant_domains (lower(domain))
  WHERE is_verified = true;

CREATE INDEX IF NOT EXISTS idx_tenant_domains_tenant
  ON public.tenant_domains (tenant_id);

ALTER TABLE public.tenant_domains ENABLE ROW LEVEL SECURITY;

-- Platform admins can do anything; shop owner/admin can read their own domains
CREATE POLICY tenant_domains_read ON public.tenant_domains
  FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[])
  );

-- Only platform admins can create/modify domains (owners cannot hijack other domains)
CREATE POLICY tenant_domains_admin ON public.tenant_domains
  FOR ALL TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- =====================================================================
-- 3. Update get_storefront to support tenant_domains table
--    Removes hardcoded 'yourplatform.com' — now uses PLATFORM_BASE_DOMAIN
--    which is set as a Postgres setting or falls back to slug match.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.get_storefront(p_host text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id',             t.id,
    'name',           t.name,
    'currency',       t.currency,
    'default_locale', t.default_locale,
    'locales',        t.locales,
    'theme',          jsonb_build_object(
                        'tokens',      th.tokens,
                        'logo_url',    th.logo_url,
                        'favicon_url', th.favicon_url
                      )
  )
  FROM   public.tenants t
  LEFT   JOIN public.tenant_themes th ON th.tenant_id = t.id
  WHERE  t.is_active
    AND  (
           -- 1. Exact match on the primary custom_domain field
           lower(t.custom_domain) = lower(p_host)
           -- 2. Slug-based platform subdomain  (slug.platform.com)
           OR lower(t.slug || '.' || current_setting('app.platform_domain', true)) = lower(p_host)
           -- 3. Any verified extra domain in tenant_domains
           OR EXISTS (
             SELECT 1
             FROM   public.tenant_domains td
             WHERE  td.tenant_id = t.id
               AND  lower(td.domain) = lower(p_host)
               AND  td.is_verified = true
           )
         )
  LIMIT 1;
$$;

-- Keep existing grants
GRANT EXECUTE ON FUNCTION public.get_storefront(text) TO anon, authenticated;

-- =====================================================================
-- 4. Set platform_domain config (matches DEV_TENANT_SLUG logic in tenant.ts)
--    Override in production via: ALTER DATABASE ... SET app.platform_domain = 'yourdomain.com'
-- =====================================================================
ALTER DATABASE postgres SET app.platform_domain = 'yourplatform.com';

-- =====================================================================
-- 5. seed_new_tenant: seeds default categories + sample product for new shops
-- =====================================================================
CREATE OR REPLACE FUNCTION public.seed_new_tenant(
  p_tenant_id uuid,
  p_owner_id  uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cat_femme    uuid;
  v_cat_homme    uuid;
  v_cat_enfants  uuid;
  v_cat_acc      uuid;
  v_product_id   uuid;
BEGIN
  -- Insert default categories (fashion/retail)
  INSERT INTO categories (tenant_id, name, slug, is_active, position)
  VALUES
    (p_tenant_id, 'Femme',       'femme',       true, 1),
    (p_tenant_id, 'Homme',       'homme',       true, 2),
    (p_tenant_id, 'Enfants',     'enfants',     true, 3),
    (p_tenant_id, 'Accessoires', 'accessoires', true, 4)
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_cat_femme;

  -- Fetch the ids (in case of conflict, ON CONFLICT skips RETURNING)
  SELECT id INTO v_cat_femme    FROM categories WHERE tenant_id = p_tenant_id AND slug = 'femme'       LIMIT 1;
  SELECT id INTO v_cat_homme    FROM categories WHERE tenant_id = p_tenant_id AND slug = 'homme'       LIMIT 1;
  SELECT id INTO v_cat_enfants  FROM categories WHERE tenant_id = p_tenant_id AND slug = 'enfants'     LIMIT 1;
  SELECT id INTO v_cat_acc      FROM categories WHERE tenant_id = p_tenant_id AND slug = 'accessoires' LIMIT 1;

  -- Insert default tenant theme if none exists
  INSERT INTO tenant_themes (tenant_id, tokens)
  VALUES (p_tenant_id, '{}'::jsonb)
  ON CONFLICT DO NOTHING;

  -- Insert sample product in Femme category
  INSERT INTO products (tenant_id, category_id, name, slug, description, status, tva_rate)
  VALUES (
    p_tenant_id,
    v_cat_femme,
    'Article Exemple',
    'article-exemple-' || substr(p_tenant_id::text, 1, 8),
    'Modifiez ou supprimez ce produit exemple. Ajoutez vos propres articles depuis Produits → Nouveau.',
    'draft',
    19
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_product_id;

  -- Add a sample variant for the product
  IF v_product_id IS NOT NULL THEN
    INSERT INTO product_variants (tenant_id, product_id, options, price_millimes, stock, track_stock)
    VALUES (p_tenant_id, v_product_id, '"Taille Unique"', 49900, 10, true)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.seed_new_tenant(uuid, uuid) TO service_role;

-- =====================================================================
-- 6. onboarding_status: view that returns checklist per tenant
-- =====================================================================
CREATE OR REPLACE VIEW public.tenant_onboarding_status AS
SELECT
  t.id AS tenant_id,
  -- Tax identity: legal_name or tax_id filled in
  (t.legal_name IS NOT NULL AND length(trim(t.legal_name)) > 0) AS has_fiscal_identity,
  -- At least one active product
  EXISTS (
    SELECT 1 FROM public.products p WHERE p.tenant_id = t.id AND p.status = 'active'
  ) AS has_product,
  -- At least one verified custom domain
  EXISTS (
    SELECT 1 FROM public.tenant_domains td WHERE td.tenant_id = t.id AND td.is_verified = true
  ) AS has_domain,
  -- At least one enabled payment provider
  EXISTS (
    SELECT 1 FROM public.tenant_payment_providers pp
    WHERE pp.tenant_id = t.id AND pp.enabled = true AND pp.encrypted_creds IS NOT NULL
  ) AS has_payment
FROM public.tenants t;

GRANT SELECT ON public.tenant_onboarding_status TO service_role;

