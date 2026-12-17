import { requireAdmin } from "@/lib/admin/session";
import {
  listSuppliers,
  listPurchaseOrders,
  listSupplierInvoices,
  getPayablesAging,
  getReorderSuggestions,
} from "@/lib/erp/purchasing";
import { PurchasingOverviewClient } from "./PurchasingOverviewClient";

export default async function PurchasingOverviewPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const [suppliers, orders, invoices, aging, suggestions] = await Promise.all([
    listSuppliers(tenant.id),
    listPurchaseOrders(tenant.id),
    listSupplierInvoices(tenant.id),
    getPayablesAging(tenant.id),
    getReorderSuggestions(tenant.id),
  ]);

  const totalPayablesDue = aging.reduce((sum, a) => sum + a.totalDueMillimes, 0);
  const pendingOrdersCount = orders.filter((o) => o.status === "sent" || o.status === "partially_received").length;
  const draftOrdersCount = orders.filter((o) => o.status === "draft").length;

  return (
    <PurchasingOverviewClient
      suppliersCount={suppliers.length}
      totalPayablesDueMillimes={totalPayablesDue}
      pendingOrdersCount={pendingOrdersCount}
      draftOrdersCount={draftOrdersCount}
      suggestionsCount={suggestions.length}
      recentOrders={orders.slice(0, 5)}
      agingSummary={aging.slice(0, 5)}
    />
  );
}

