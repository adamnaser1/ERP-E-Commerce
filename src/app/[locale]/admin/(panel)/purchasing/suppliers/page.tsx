import { requireAdmin } from "@/lib/admin/session";
import { listSuppliers } from "@/lib/erp/purchasing";
import { getLocations } from "@/lib/erp/inventory";
import { SuppliersClient } from "./SuppliersClient";

export default async function SuppliersPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const [suppliers, locations] = await Promise.all([
    listSuppliers(tenant.id),
    getLocations(tenant.id),
  ]);

  return <SuppliersClient suppliers={suppliers} locations={locations} />;
}

