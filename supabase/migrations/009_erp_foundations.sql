-- Migration 009: ERP Foundations
-- Roles (cashier, accountant), permission helpers, document sequences,
-- attachments private bucket, and CSV import staging.
-- Never edit this after applying. Continue numbering from 010.

-- =====================================================================
-- 1. member_role enum expansion
-- =====================================================================
ALTER TYPE public.member_role ADD VALUE IF NOT EXISTS 'cashier';
ALTER TYPE public.member_role ADD VALUE IF NOT EXISTS 'accountant';

-- =====================================================================
-- 2. has_feature SQL function
-- =====================================================================
CREATE OR REPLACE FUNCTION public.has_feature(p_tenant uuid, p_feature text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_features
    WHERE tenant_id = p_tenant
      AND feature = p_feature
      AND enabled = true
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_feature(uuid, text) TO anon, authenticated, service_role;

-- =====================================================================
-- 3. Document sequences & gap-free generator
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.document_sequences (
  tenant_id     uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  doc_type      text        NOT NULL,
  fiscal_year   int         NOT NULL DEFAULT date_part('year', CURRENT_DATE)::int,
  last_val      bigint      NOT NULL DEFAULT 0,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, doc_type, fiscal_year)
);

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'document_sequences' AND policyname = 'document_sequences_tenant'
  ) THEN
    CREATE POLICY document_sequences_tenant ON public.document_sequences
      FOR ALL TO authenticated
      USING (public.is_member(tenant_id, ARRAY['owner', 'admin', 'staff', 'cashier', 'accountant']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner', 'admin', 'staff', 'cashier', 'accountant']::public.member_role[]));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_tenant uuid,
  p_doc_type text,
  p_prefix text DEFAULT '',
  p_pad_length int DEFAULT 4
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year int := date_part('year', CURRENT_DATE)::int;
  v_val bigint;
  v_formatted text;
BEGIN
  INSERT INTO public.document_sequences (tenant_id, doc_type, fiscal_year, last_val, updated_at)
  VALUES (p_tenant, p_doc_type, v_year, 1, now())
  ON CONFLICT (tenant_id, doc_type, fiscal_year)
  DO UPDATE SET last_val = document_sequences.last_val + 1, updated_at = now()
  RETURNING last_val INTO v_val;

  IF p_prefix <> '' THEN
    v_formatted := p_prefix || '-' || v_year::text || '-' || lpad(v_val::text, p_pad_length, '0');
  ELSE
    v_formatted := lpad(v_val::text, p_pad_length, '0');
  END IF;

  RETURN v_formatted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, text, text, int) TO authenticated, service_role;

-- =====================================================================
-- 4. Shared append-only trigger function for immutable records
-- =====================================================================
CREATE OR REPLACE FUNCTION public.enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Immutable record: update not allowed on finalized document' USING ERRCODE = '23514';
  ELSIF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Immutable record: delete not allowed on finalized document' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

-- =====================================================================
-- 5. Attachments private bucket and storage policies
-- =====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attachments',
  'attachments',
  false,
  10485760, -- 10MB limit
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'attachments_member_read'
  ) THEN
    CREATE POLICY attachments_member_read ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'attachments'
        AND (
          public.is_platform_admin()
          OR public.is_member((storage.foldername(name))[1]::uuid, ARRAY['owner', 'admin', 'staff', 'cashier', 'accountant']::public.member_role[])
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'attachments_member_insert'
  ) THEN
    CREATE POLICY attachments_member_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'attachments'
        AND (
          public.is_platform_admin()
          OR public.is_member((storage.foldername(name))[1]::uuid, ARRAY['owner', 'admin', 'staff', 'cashier']::public.member_role[])
        )
      );
  END IF;
END $$;

-- =====================================================================
-- 6. csv_imports table
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.csv_imports (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entity_type    text        NOT NULL CHECK (entity_type IN ('products', 'suppliers', 'customers', 'opening_stock')),
  filename       text        NOT NULL,
  status         text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'validating', 'processing', 'completed', 'failed')),
  total_rows     int         NOT NULL DEFAULT 0,
  imported_rows  int         NOT NULL DEFAULT 0,
  error_rows     int         NOT NULL DEFAULT 0,
  errors         jsonb       NOT NULL DEFAULT '[]'::jsonb,
  created_by     uuid        REFERENCES auth.users(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  completed_at   timestamptz
);

ALTER TABLE public.csv_imports ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'csv_imports' AND policyname = 'csv_imports_tenant'
  ) THEN
    CREATE POLICY csv_imports_tenant ON public.csv_imports
      FOR ALL TO authenticated
      USING (public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[]));
  END IF;
END $$;

-- =====================================================================
-- 7. Seed feature flags for demo tenant
-- =====================================================================
INSERT INTO public.tenant_features (tenant_id, feature, enabled)
VALUES
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'erp_inventory', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'erp_purchasing', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'pos', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'erp_finance', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'erp_accounting', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'crm_marketing', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'analytics', true),
  ('190d545e-3050-4d43-aa65-c6c7b9546919', 'ai_chatbot', true)
ON CONFLICT (tenant_id, feature) DO UPDATE SET enabled = true;

