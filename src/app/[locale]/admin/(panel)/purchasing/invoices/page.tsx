import { requireAdmin } from "@/lib/admin/session";
import {
  listSupplierInvoices,
  listSuppliers,
  listPurchaseOrders,
} from "@/lib/erp/purchasing";
import { InvoicesClient } from "./InvoicesClient";

export default async function SupplierInvoicesPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const [invoices, suppliers, orders] = await Promise.all([
    listSupplierInvoices(tenant.id),
    listSuppliers(tenant.id),
    listPurchaseOrders(tenant.id),
  ]);

  return (
    <InvoicesClient
      invoices={invoices}
      suppliers={suppliers}
      orders={orders.filter((o) => o.status !== "draft" && o.status !== "cancelled")}
    />
  );
}

