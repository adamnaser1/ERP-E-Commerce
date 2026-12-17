import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocations } from "@/lib/erp/inventory";
import { InventoryClient, type InventoryItem, type LocationItem } from "./InventoryClient";

export default async function AdminInventoryPage() {
  const { tenant, locale } = await requireAdmin([
    "owner",
    "admin",
    "staff",
    "cashier",
    "accountant",
  ]);

  const admin = createAdminClient();

  // 1. Fetch tenant locations
  const locationsData = await getLocations(tenant.id);
  const locations: LocationItem[] = locationsData.map((l) => ({
    id: l.id,
    name: l.name,
    slug: l.slug,
    address: l.address,
    isOnlineDefault: l.isOnlineDefault,
    isActive: l.isActive,
  }));

  // 2. Fetch all products and variants with their stock levels
  const { data: productsData } = await admin
    .from("products")
    .select(`
      id,
      name,
      images,
      product_variants (
        id,
        sku,
        barcode,
        price_millimes,
        avg_cost_millimes,
        reorder_level,
        reorder_qty,
        options,
        stock
      )
    `)
    .eq("tenant_id", tenant.id);

  // 3. Fetch all stock_levels rows
  const { data: stockLevelsData } = await admin
    .from("stock_levels")
    .select("location_id, variant_id, stock, locations(name)")
    .eq("tenant_id", tenant.id);

  const levelMap = new Map<string, { stock: number; locationName: string }>();
  for (const sl of stockLevelsData ?? []) {
    const locName = (sl.locations as unknown as { name: string } | null)?.name ?? "Inconnu";
    levelMap.set(`${sl.variant_id}:${sl.location_id}`, {
      stock: sl.stock,
      locationName: locName,
    });
  }

  // 4. Flatten items
  const items: InventoryItem[] = [];

  for (const p of productsData ?? []) {
    const pName = p.name;
    const productName =
      typeof pName === "object" && pName !== null
        ? (pName as Record<string, string>)[tenant.default_locale] ||
          Object.values(pName as Record<string, string>)[0] ||
          "Produit sans nom"
        : String(pName ?? "Produit sans nom");

    const img = (p.images as string[] | null)?.[0] ?? null;

    for (const v of p.product_variants ?? []) {
      const opts = v.options as { label?: string; color?: string } | null;
      const variantLabel = opts?.label || opts?.color || "";

      // For each location, output row
      for (const loc of locations) {
        const key = `${v.id}:${loc.id}`;
        const level = levelMap.get(key);
        const currentStock = level ? level.stock : 0;

        items.push({
          variantId: v.id,
          productId: p.id,
          productName,
          variantLabel,
          sku: v.sku,
          barcode: v.barcode,
          imageUrl: img,
          priceMillimes: Number(v.price_millimes) || 0,
          avgCostMillimes: Number(v.avg_cost_millimes) || 0,
          reorderLevel: v.reorder_level ?? 5,
          reorderQty: v.reorder_qty ?? 10,
          locationId: loc.id,
          locationName: loc.name,
          stock: currentStock,
        });
      }
    }
  }

  // 5. Tenant settings
  const { data: tenantSettings } = await admin
    .from("tenants")
    .select("allow_negative_stock")
    .eq("id", tenant.id)
    .single();

  const allowNegativeStock = tenantSettings?.allow_negative_stock ?? false;

  return (
    <InventoryClient
      items={items}
      locations={locations}
      tenantId={tenant.id}
      allowNegativeStock={allowNegativeStock}
      locale={locale}
    />
  );
}

