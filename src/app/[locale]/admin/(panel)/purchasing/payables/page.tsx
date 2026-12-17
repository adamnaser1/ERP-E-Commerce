import { requireAdmin } from "@/lib/admin/session";
import {
  getPayablesAging,
  listSuppliers,
  listSupplierInvoices,
} from "@/lib/erp/purchasing";
import { PayablesAgingClient } from "./PayablesAgingClient";

export default async function PayablesAgingPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const [aging, suppliers, invoices] = await Promise.all([
    getPayablesAging(tenant.id),
    listSuppliers(tenant.id),
    listSupplierInvoices(tenant.id, { status: "pending" }),
  ]);

  return (
    <PayablesAgingClient
      aging={aging}
      suppliers={suppliers}
      pendingInvoices={invoices}
    />
  );
}

