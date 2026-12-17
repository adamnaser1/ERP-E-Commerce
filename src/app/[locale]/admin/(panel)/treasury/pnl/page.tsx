import { requireAdmin } from "@/lib/admin/session";
import { getTreasuryPnl } from "@/lib/erp/treasury";
import { PnlClient } from "./PnlClient";

export const metadata = {
  title: "Compte de Résultat (P&L) | Administration",
};

export default async function PnlPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "accountant"]);

  const pnl = await getTreasuryPnl(tenant.id);

  return <PnlClient pnl={pnl} currentUser={{ id: userId, role }} />;
}

