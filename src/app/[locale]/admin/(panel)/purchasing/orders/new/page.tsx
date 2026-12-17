import { requireAdmin } from "@/lib/admin/session";
import { listSuppliers } from "@/lib/erp/purchasing";
import { getLocations } from "@/lib/erp/inventory";
import { createAdminClient } from "@/lib/supabase/admin";
import { OrderBuilderClient } from "./OrderBuilderClient";

export default async function NewPurchaseOrderPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff"]);
  const admin = createAdminClient();

  const [suppliers, locations, variantsRes] = await Promise.all([
    listSuppliers(tenant.id),
    getLocations(tenant.id),
    admin
      .from("product_variants")
      .select(`
        id,
        sku,
        barcode,
        avg_cost_millimes,
        last_cost_millimes,
        price_millimes,
        product:products(title_fr)
      `)
      .eq("tenant_id", tenant.id),
  ]);

  type VariantRow = {
    id: string;
    sku: string | null;
    barcode: string | null;
    avg_cost_millimes: number;
    last_cost_millimes: number;
    price_millimes: number;
    product: { title_fr: string } | null;
  };

  const variants = ((variantsRes.data as unknown as VariantRow[]) ?? []).map((v) => ({
    id: v.id,
    sku: v.sku,
    barcode: v.barcode,
    productName: v.product?.title_fr ?? "Produit",
    defaultCostMillimes: Number(v.last_cost_millimes) || Number(v.avg_cost_millimes) || 0,
  }));

  return (
    <OrderBuilderClient
      suppliers={suppliers}
      locations={locations}
      variants={variants}
    />
  );
}

