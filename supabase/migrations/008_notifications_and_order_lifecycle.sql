-- Migration 008: Notifications outbox, tenant settings, and order lifecycle
-- Never edit this after applying. Continue numbering from 009.

-- =====================================================================
-- 1. notification_outbox table
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  event            text        NOT NULL,
  channel          text        NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
  recipient        text        NOT NULL,
  idempotency_key  text        NOT NULL,
  payload          jsonb       NOT NULL DEFAULT '{}'::jsonb,
  status           text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts         int         NOT NULL DEFAULT 0,
  max_attempts     int         NOT NULL DEFAULT 5,
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  error            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  sent_at          timestamptz,
  CONSTRAINT notification_outbox_idempotency_key_unique UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_queue
  ON public.notification_outbox (status, next_attempt_at)
  WHERE status IN ('pending', 'failed') AND attempts < max_attempts;

CREATE INDEX IF NOT EXISTS idx_notification_outbox_tenant
  ON public.notification_outbox (tenant_id, created_at DESC);

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'notification_outbox' AND policyname = 'notification_outbox_read'
  ) THEN
    CREATE POLICY notification_outbox_read ON public.notification_outbox
      FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[])
      );
  END IF;
END $$;

-- =====================================================================
-- 2. tenant_notification_settings table
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.tenant_notification_settings (
  tenant_id                   uuid        PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  notify_order_created        boolean     NOT NULL DEFAULT true,
  notify_order_confirmed      boolean     NOT NULL DEFAULT true,
  notify_order_shipped        boolean     NOT NULL DEFAULT true,
  notify_order_delivered      boolean     NOT NULL DEFAULT true,
  notify_order_cancelled      boolean     NOT NULL DEFAULT true,
  notify_owner_new_order      boolean     NOT NULL DEFAULT true,
  notify_owner_low_stock      boolean     NOT NULL DEFAULT true,
  notify_owner_payment_failed boolean     NOT NULL DEFAULT true,
  owner_email                 text,
  owner_phone                 text,
  low_stock_threshold         int         NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  whatsapp_enabled            boolean     NOT NULL DEFAULT true,
  email_enabled               boolean     NOT NULL DEFAULT true,
  sms_enabled                 boolean     NOT NULL DEFAULT false,
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tenant_notification_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'tenant_notification_settings' AND policyname = 'tenant_notification_settings_read'
  ) THEN
    CREATE POLICY tenant_notification_settings_read ON public.tenant_notification_settings
      FOR SELECT TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[])
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'tenant_notification_settings' AND policyname = 'tenant_notification_settings_write'
  ) THEN
    CREATE POLICY tenant_notification_settings_write ON public.tenant_notification_settings
      FOR ALL TO authenticated
      USING (
        public.is_platform_admin()
        OR public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[])
      )
      WITH CHECK (
        public.is_platform_admin()
        OR public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[])
      );
  END IF;
END $$;

-- Populate default notification settings for existing tenants
INSERT INTO public.tenant_notification_settings (tenant_id, owner_email, owner_phone)
SELECT id, email, phone FROM public.tenants
ON CONFLICT (tenant_id) DO NOTHING;

-- =====================================================================
-- 3. Stored function: fetch and lock outbox batch
-- =====================================================================
CREATE OR REPLACE FUNCTION public.claim_notifications_batch(p_limit int DEFAULT 25)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.notification_outbox
  SET status = 'sending'
  WHERE id IN (
    SELECT id
    FROM public.notification_outbox
    WHERE status IN ('pending', 'failed')
      AND attempts < max_attempts
      AND next_attempt_at <= now()
    ORDER BY next_attempt_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_notifications_batch(int) TO service_role;

