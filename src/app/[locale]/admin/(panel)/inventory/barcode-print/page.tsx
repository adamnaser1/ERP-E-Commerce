import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { BarcodePrintClient, type PrintableVariant } from "./BarcodePrintClient";

export default async function AdminBarcodePrintPage() {
  const { tenant, locale } = await requireAdmin([
    "owner",
    "admin",
    "staff",
    "cashier",
  ]);

  const admin = createAdminClient();

  const { data: productsData } = await admin
    .from("products")
    .select(`
      id,
      name,
      product_variants (
        id,
        sku,
        barcode,
        price_millimes,
        options
      )
    `)
    .eq("tenant_id", tenant.id);

  const variants: PrintableVariant[] = [];

  for (const p of productsData ?? []) {
    const pName = p.name;
    const productName =
      typeof pName === "object" && pName !== null
        ? (pName as Record<string, string>)[tenant.default_locale] ||
          Object.values(pName as Record<string, string>)[0] ||
          "Produit"
        : String(pName ?? "Produit");

    for (const v of p.product_variants ?? []) {
      const opts = v.options as { label?: string; color?: string } | null;
      const variantLabel = opts?.label || opts?.color || "";

      variants.push({
        variantId: v.id,
        productName,
        variantLabel,
        sku: v.sku,
        barcode: v.barcode,
        priceMillimes: Number(v.price_millimes) || 0,
      });
    }
  }

  return (
    <BarcodePrintClient
      shopName={tenant.name}
      variants={variants}
      locale={locale}
    />
  );
}

