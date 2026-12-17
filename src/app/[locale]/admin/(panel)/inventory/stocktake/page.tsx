import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { StocktakeListClient } from "./StocktakeListClient";

export default async function AdminStocktakePage() {
  const { tenant, locale } = await requireAdmin([
    "owner",
    "admin",
    "staff",
  ]);

  const admin = createAdminClient();

  // 1. Fetch sessions
  const { data: sessionsData } = await admin
    .from("stocktake_sessions")
    .select("*, locations(name)")
    .eq("tenant_id", tenant.id)
    .order("opened_at", { ascending: false });

  const sessions = (sessionsData ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    locationName: (s.locations as { name: string } | null)?.name ?? "Inconnu",
    status: s.status as "open" | "closed",
    openedAt: s.opened_at,
    closedAt: s.closed_at,
  }));

  // 2. Fetch locations
  const { data: locationsData } = await admin
    .from("locations")
    .select("id, name")
    .eq("tenant_id", tenant.id);

  const locations = (locationsData ?? []).map((l) => ({ id: l.id, name: l.name }));

  return (
    <StocktakeListClient
      sessions={sessions}
      locations={locations}
      locale={locale}
    />
  );
}

