import { requireAdmin } from "@/lib/admin/session";
import { getIndicativeVatReport } from "@/lib/erp/purchasing";
import { VatReportClient } from "./VatReportClient";

export default async function VatReportPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "accountant"]);

  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .split("T")[0];
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .split("T")[0];

  const report = await getIndicativeVatReport(
    tenant.id,
    firstDayOfMonth,
    lastDayOfMonth
  );

  return <VatReportClient initialReport={report} />;
}

