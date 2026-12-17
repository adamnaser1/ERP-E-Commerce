import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { StocktakeSessionClient, type VariantInventoryData } from "../StocktakeSessionClient";

interface Props {
  params: Promise<{
    id: string;
  }>;
}

export default async function AdminStocktakeSessionPage({ params }: Props) {
  const { tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const { id: sessionId } = await params;
  const admin = createAdminClient();

  // 1. Fetch session
  const { data: session, error: sessErr } = await admin
    .from("stocktake_sessions")
    .select("*, locations(name)")
    .eq("id", sessionId)
    .eq("tenant_id", tenant.id)
    .single();

  if (sessErr || !session) notFound();

  const locationName = (session.locations as { name: string } | null)?.name ?? "Inconnu";

  // 2. Fetch existing counts in this session
  const { data: countsData } = await admin
    .from("stocktake_counts")
    .select("variant_id, counted_qty, note")
    .eq("session_id", sessionId);

  const countMap = new Map<string, { counted: number; note: string | null }>();
  for (const c of countsData ?? []) {
    countMap.set(c.variant_id, { counted: c.counted_qty, note: c.note });
  }

  // 3. Fetch all variants and stock levels for this location
  const { data: productsData } = await admin
    .from("products")
    .select(`
      id,
      name,
      product_variants (
        id,
        sku,
        barcode,
        avg_cost_millimes,
        options
      )
    `)
    .eq("tenant_id", tenant.id);

  const { data: levelsData } = await admin
    .from("stock_levels")
    .select("variant_id, stock")
    .eq("location_id", session.location_id);

  const levelMap = new Map<string, number>();
  for (const l of levelsData ?? []) {
    levelMap.set(l.variant_id, l.stock);
  }

  const variants: VariantInventoryData[] = [];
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
      const systemStock = levelMap.get(v.id) ?? 0;
      const countInfo = countMap.get(v.id);

      variants.push({
        variantId: v.id,
        productName,
        variantLabel,
        sku: v.sku,
        barcode: v.barcode,
        systemStock,
        countedStock: countInfo ? countInfo.counted : 0,
        avgCostMillimes: Number(v.avg_cost_millimes) || 0,
        note: countInfo?.note ?? null,
      });
    }
  }

  return (
    <StocktakeSessionClient
      sessionId={session.id}
      sessionName={session.name}
      locationName={locationName}
      status={session.status as "open" | "closed"}
      variants={variants}
      locale={locale}
    />
  );
}

