-- 018_automation_workflows.sql
-- Background Automation Workflows: Rules & Execution History

CREATE TABLE IF NOT EXISTS public.automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  rule_key text NOT NULL CHECK (rule_key IN (
    'low_stock_alert',
    'post_delivery_review',
    'stale_pending_order_alert',
    'daily_owner_digest'
  )),
  name text NOT NULL,
  description text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_run_at timestamptz,
  last_status text CHECK (last_status IN ('success', 'error', 'skipped')),
  runs_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, rule_key)
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_tenant
  ON public.automation_rules(tenant_id, is_enabled);

ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage automation_rules" ON public.automation_rules;
CREATE POLICY "Admins manage automation_rules" ON public.automation_rules
  FOR ALL TO authenticated
  USING (public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[]))
  WITH CHECK (public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[]));

DROP POLICY IF EXISTS "Service role full access automation_rules" ON public.automation_rules;
CREATE POLICY "Service role full access automation_rules" ON public.automation_rules
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  rule_key text NOT NULL,
  trigger_source text NOT NULL DEFAULT 'cron' CHECK (trigger_source IN ('cron', 'manual')),
  items_matched int NOT NULL DEFAULT 0,
  actions_enqueued int NOT NULL DEFAULT 0,
  summary text,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'error')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_tenant_created
  ON public.automation_runs(tenant_id, created_at DESC);

ALTER TABLE public.automation_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read automation_runs" ON public.automation_runs;
CREATE POLICY "Admins read automation_runs" ON public.automation_runs
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id, ARRAY['owner', 'admin']::public.member_role[]));

DROP POLICY IF EXISTS "Service role full access automation_runs" ON public.automation_runs;
CREATE POLICY "Service role full access automation_runs" ON public.automation_runs
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- Seed default automation rules for all existing tenants
INSERT INTO public.automation_rules (tenant_id, rule_key, name, description, is_enabled, config)
SELECT t.id, r.rule_key, r.name, r.description, true, r.config
FROM public.tenants t
CROSS JOIN (
  VALUES
    ('low_stock_alert', 'Alerte Stock Critique', 'Notifie automatiquement le gérant dès qu''une variante passe sous le seuil critique.', '{"threshold": 5}'::jsonb),
    ('post_delivery_review', 'Relance Avis Post-Livraison', 'Invite automatiquement le client à laisser un avis vérifié après la livraison de sa commande.', '{"delay_days": 3}'::jsonb),
    ('stale_pending_order_alert', 'Commandes En Attente (> 24h)', 'Alerte le gérant lorsqu''une commande reste en statut pending trop longtemps.', '{"stale_hours": 24}'::jsonb),
    ('daily_owner_digest', 'Résumé Quotidien Gérant', 'Envoie un bilan journalier (CA, commandes, visiteurs, ruptures) au propriétaire.', '{"hour": 20}'::jsonb)
) AS r(rule_key, name, description, config)
ON CONFLICT (tenant_id, rule_key) DO NOTHING;

