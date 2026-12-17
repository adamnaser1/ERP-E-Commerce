import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Check if a feature flag is enabled for a tenant.
 * Respects the expires_at date if set.
 */
export async function hasFeature(tenantId: string, feature: string): Promise<boolean> {
  const { data } = await createAdminClient()
    .from("tenant_features")
    .select("enabled, expires_at")
    .eq("tenant_id", tenantId)
    .eq("feature", feature)
    .maybeSingle();

  if (!data || !data.enabled) return false;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return false;
  return true;
}

/**
 * All valid feature flag names.
 */
export type FeatureFlag =
  | "analytics"
  | "ai_chatbot"
  | "ai_reports"
  | "pos"
  | "erp_inventory"
  | "erp_purchasing"
  | "erp_finance"
  | "erp_accounting"
  | "crm_marketing"
  | "hr";

/**
 * Throws notFound() if the feature flag is not enabled for the given tenant.
 * Use at the top of Server Actions and page components.
 */
export async function requireFeature(tenantId: string, feature: FeatureFlag): Promise<void> {
  const { notFound } = await import("next/navigation");
  const enabled = await hasFeature(tenantId, feature);
  if (!enabled) notFound();
}

