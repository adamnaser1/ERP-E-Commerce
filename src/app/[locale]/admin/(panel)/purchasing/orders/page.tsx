import { requireAdmin } from "@/lib/admin/session";
import { listPurchaseOrders, listSuppliers } from "@/lib/erp/purchasing";
import { OrdersClient } from "./OrdersClient";

export default async function PurchaseOrdersPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const [orders, suppliers] = await Promise.all([
    listPurchaseOrders(tenant.id),
    listSuppliers(tenant.id),
  ]);

  return <OrdersClient orders={orders} suppliers={suppliers} />;
}

