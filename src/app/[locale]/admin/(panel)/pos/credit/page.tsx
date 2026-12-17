import { requireAdmin } from "@/lib/admin/session";
import { listCustomerCreditBalances, getActiveCashSession } from "@/lib/erp/pos";
import { CreditClient } from "./CreditClient";

export default async function CreditPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);

  const customers = await listCustomerCreditBalances(tenant.id);
  const activeSession = await getActiveCashSession(tenant.id);

  return (
    <CreditClient
      tenantId={tenant.id}
      initialCustomers={customers}
      activeSessionId={activeSession?.id || null}
      currentUser={{ id: userId, role }}
    />
  );
}

