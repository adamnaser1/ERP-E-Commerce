import { requireAdmin } from "@/lib/admin/session";
import { requireFeature } from "@/lib/features";
import { fetchAnalyticsData } from "@/lib/analytics/server";
import { AnalyticsClient } from "./AnalyticsClient";

export const metadata = {
  title: "Analyses & Trafic Visiteurs | Tableau de bord",
};

export default async function AnalyticsPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "accountant", "staff"]);

  // Premium feature guard
  await requireFeature(tenant.id, "analytics");

  const initialData = await fetchAnalyticsData(tenant.id, "30d");

  return (
    <div className="space-y-6">
      <AnalyticsClient
        initialData={initialData}
        tenantId={tenant.id}
      />
    </div>
  );
}
