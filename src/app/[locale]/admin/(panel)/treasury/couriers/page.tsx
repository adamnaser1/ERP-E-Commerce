import { requireAdmin } from "@/lib/admin/session";
import {
  listCourierSettlements,
  listMoneyAccounts,
  getPendingCodBalance,
} from "@/lib/erp/treasury";
import { CouriersClient } from "./CouriersClient";

export const metadata = {
  title: "Bordereaux Livreurs COD | Administration",
};

export default async function CouriersPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "accountant", "staff"]);

  const [settlements, accounts, pendingCod] = await Promise.all([
    listCourierSettlements(tenant.id),
    listMoneyAccounts(tenant.id),
    getPendingCodBalance(tenant.id),
  ]);

  return (
    <CouriersClient
      settlements={settlements}
      accounts={accounts}
      pendingCod={pendingCod}
      currentUser={{ id: userId, role }}
    />
  );
}

