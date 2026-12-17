import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { AutomationsClient } from "./AutomationsClient";

export default async function AdminAutomationsPage() {
  const { tenant } = await requireAdmin(["owner", "admin"]);
  const admin = createAdminClient();

  const [{ data: rules }, { data: runs }] = await Promise.all([
    admin
      .from("automation_rules")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("rule_key", { ascending: true }),
    admin
      .from("automation_runs")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return (
    <AutomationsClient
      initialRules={(rules as any[]) ?? []}
      initialRuns={(runs as any[]) ?? []}
    />
  );
}
