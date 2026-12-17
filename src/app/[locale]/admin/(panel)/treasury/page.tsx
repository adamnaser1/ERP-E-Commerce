import { requireAdmin } from "@/lib/admin/session";
import {
  listMoneyAccounts,
  listRecentMoneyMovements,
  getPendingCodBalance,
} from "@/lib/erp/treasury";
import { TreasuryClient } from "./TreasuryClient";

export const metadata = {
  title: "Trésorerie & Liquidités | Administration",
};

export default async function TreasuryPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "accountant", "staff"]);

  const [accounts, recentMovements, pendingCod] = await Promise.all([
    listMoneyAccounts(tenant.id),
    listRecentMoneyMovements(tenant.id, 50),
    getPendingCodBalance(tenant.id),
  ]);

  return (
    <TreasuryClient
      accounts={accounts}
      recentMovements={recentMovements}
      pendingCod={pendingCod}
      currentUser={{ id: userId, role }}
    />
  );
}

