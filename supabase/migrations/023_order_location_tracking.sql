-- 023_order_location_tracking.sql
-- Live package location tracking for customer orders and admin logistics

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tracking_code text,
  ADD COLUMN IF NOT EXISTS courier_name text,
  ADD COLUMN IF NOT EXISTS current_location text,
  ADD COLUMN IF NOT EXISTS current_city text,
  ADD COLUMN IF NOT EXISTS current_governorate text,
  ADD COLUMN IF NOT EXISTS current_lat double precision,
  ADD COLUMN IF NOT EXISTS current_lng double precision,
  ADD COLUMN IF NOT EXISTS location_updated_at timestamptz;

CREATE TABLE IF NOT EXISTS public.order_tracking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  location_name text NOT NULL,
  city text,
  governorate text,
  lat double precision,
  lng double precision,
  status_note text,
  courier_name text,
  tracking_code text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_tracking_events_order
  ON public.order_tracking_events(tenant_id, order_id, created_at DESC);

ALTER TABLE public.order_tracking_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage order_tracking_events" ON public.order_tracking_events;
CREATE POLICY "Staff can manage order_tracking_events" ON public.order_tracking_events
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on order_tracking_events" ON public.order_tracking_events;
CREATE POLICY "Service role full access on order_tracking_events" ON public.order_tracking_events
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);
