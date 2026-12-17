import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickLocalized } from "@/lib/content";

export type CategoryOption = { id: string; label: string };

/** Flat list for <select>, children shown under their parent ("Femmes > Robes"). */
export async function getCategoryOptions(
  supabase: SupabaseClient, tenantId: string, locale: string, defaultLocale: string,
): Promise<CategoryOption[]> {
  const { data } = await supabase.from("categories").select("id, name, parent_id, position")
    .eq("tenant_id", tenantId).order("position").limit(500);
  const rows = (data ?? []) as { id: string; name: unknown; parent_id: string | null }[];
  const label = (r: { name: unknown }) => pickLocalized(r.name, locale, defaultLocale);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows.map((r) => ({
    id: r.id,
    label: r.parent_id && byId.get(r.parent_id) ? `${label(byId.get(r.parent_id)!)} › ${label(r)}` : label(r),
  })).sort((a, b) => a.label.localeCompare(b.label, locale));
}
