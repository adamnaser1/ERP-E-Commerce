import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type StockMovementKind =
  | "initial"
  | "purchase_receipt"
  | "sale"
  | "sale_return"
  | "cancel_restock"
  | "adjustment"
  | "stocktake"
  | "transfer_in"
  | "transfer_out"
  | "loss";

export interface StockLevel {
  locationId: string;
  locationName: string;
  variantId: string;
  stock: number;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  tenantId: string;
  variantId: string;
  locationId: string;
  qtyDelta: number;
  kind: StockMovementKind;
  unitCostHtMillimes: number;
  referenceType: string | null;
  referenceId: string | null;
  reason: string | null;
  actorId: string | null;
  createdAt: string;
}

export interface Location {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  address: string | null;
  isOnlineDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface LowStockVariant {
  variantId: string;
  variantSku: string | null;
  productName: string;
  stock: number;
  reorderLevel: number;
  reorderQty: number;
  locationName: string;
}

/** Record a stock movement (calls the SECURITY DEFINER DB function) */
export async function recordStockMovement(params: {
  tenantId: string;
  variantId: string;
  locationId: string;
  qtyDelta: number;
  kind: StockMovementKind;
  unitCostMillimes?: number;
  referenceType?: string;
  referenceId?: string;
  reason?: string;
  actorId?: string;
}): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("record_stock_movement", {
    p_tenant_id: params.tenantId,
    p_variant_id: params.variantId,
    p_location_id: params.locationId,
    p_qty_delta: params.qtyDelta,
    p_kind: params.kind,
    p_unit_cost_millimes: params.unitCostMillimes ?? 0,
    p_reference_type: params.referenceType ?? null,
    p_reference_id: params.referenceId ?? null,
    p_reason: params.reason ?? null,
    p_actor_id: params.actorId ?? null,
  });

  if (error) throw new Error(error.message);
  return data as string;
}

/** Transfer stock atomically between two locations */
export async function transferStock(params: {
  tenantId: string;
  variantId: string;
  fromLocationId: string;
  toLocationId: string;
  qty: number;
  reason?: string;
  actorId?: string;
}): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("transfer_stock", {
    p_tenant_id: params.tenantId,
    p_variant_id: params.variantId,
    p_from_location: params.fromLocationId,
    p_to_location: params.toLocationId,
    p_qty: params.qty,
    p_reason: params.reason ?? null,
    p_actor_id: params.actorId ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Get all locations for a tenant */
export async function getLocations(tenantId: string): Promise<Location[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("locations")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("is_online_default", { ascending: false })
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    name: r.name,
    slug: r.slug,
    address: r.address,
    isOnlineDefault: r.is_online_default,
    isActive: r.is_active,
    createdAt: r.created_at,
  }));
}

/** Get online default location id */
export async function getOnlineDefaultLocation(tenantId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("locations")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("is_online_default", true)
    .maybeSingle();
  return data?.id ?? null;
}

/** Get stock levels for all variants at a location (or all locations) */
export async function getStockLevels(params: {
  tenantId: string;
  locationId?: string;
  variantIds?: string[];
}): Promise<StockLevel[]> {
  const admin = createAdminClient();
  let q = admin
    .from("stock_levels")
    .select("*, locations(name)")
    .eq("tenant_id", params.tenantId);

  if (params.locationId) q = q.eq("location_id", params.locationId);
  if (params.variantIds?.length) q = q.in("variant_id", params.variantIds);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  return (data ?? []).map((r) => ({
    locationId: r.location_id,
    locationName: (r.locations as { name: string } | null)?.name ?? "",
    variantId: r.variant_id,
    stock: r.stock,
    updatedAt: r.updated_at,
  }));
}

/** Get movement history for a variant */
export async function getMovementHistory(params: {
  tenantId: string;
  variantId?: string;
  locationId?: string;
  kind?: StockMovementKind;
  limit?: number;
  offset?: number;
}): Promise<{ movements: StockMovement[]; count: number }> {
  const admin = createAdminClient();
  let q = admin
    .from("stock_movements")
    .select("*", { count: "exact" })
    .eq("tenant_id", params.tenantId)
    .order("created_at", { ascending: false });

  if (params.variantId) q = q.eq("variant_id", params.variantId);
  if (params.locationId) q = q.eq("location_id", params.locationId);
  if (params.kind) q = q.eq("kind", params.kind);
  q = q.range(params.offset ?? 0, (params.offset ?? 0) + (params.limit ?? 50) - 1);

  const { data, error, count } = await q;
  if (error) throw new Error(error.message);

  const movements: StockMovement[] = (data ?? []).map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    variantId: r.variant_id,
    locationId: r.location_id,
    qtyDelta: r.qty_delta,
    kind: r.kind as StockMovementKind,
    unitCostHtMillimes: r.unit_cost_ht_millimes,
    referenceType: r.reference_type,
    referenceId: r.reference_id,
    reason: r.reason,
    actorId: r.actor_id,
    createdAt: r.created_at,
  }));

  return { movements, count: count ?? 0 };
}

/** Get low-stock variants that are at or below their reorder_level */
export async function getLowStockVariants(tenantId: string): Promise<LowStockVariant[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stock_levels")
    .select(`
      stock,
      location_id,
      variant_id,
      locations!inner(name, tenant_id, is_online_default),
      product_variants!inner(sku, reorder_level, reorder_qty, products!inner(name, tenant_id))
    `)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(error.message);

  const result: LowStockVariant[] = [];
  for (const r of data ?? []) {
    const loc = r.locations as unknown as { name: string; tenant_id: string; is_online_default: boolean } | null;
    const pv = r.product_variants as unknown as { sku: string | null; reorder_level: number; reorder_qty: number; products: { name: unknown; tenant_id: string } } | null;
    if (!loc || !pv) continue;
    if (r.stock <= pv.reorder_level) {
      const pName = pv.products?.name;
      const productName = typeof pName === "object" && pName !== null
        ? Object.values(pName as Record<string, string>)[0] ?? "?"
        : String(pName ?? "?");

      result.push({
        variantId: r.variant_id,
        variantSku: pv.sku,
        productName,
        stock: r.stock,
        reorderLevel: pv.reorder_level,
        reorderQty: pv.reorder_qty,
        locationName: loc.name,
      });
    }
  }

  return result.sort((a, b) => a.stock - b.stock);
}

/** Look up a variant by barcode */
export async function barcodeToVariant(
  tenantId: string,
  barcode: string
): Promise<{ variantId: string; productName: string; sku: string | null; stock: number } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("product_variants")
    .select("id, sku, stock, barcode, products!inner(name, tenant_id)")
    .eq("barcode", barcode)
    .maybeSingle();

  if (error || !data) return null;
  const pName = (data.products as unknown as { name: unknown } | null)?.name;
  const productName = typeof pName === "object" && pName !== null
    ? Object.values(pName as Record<string, string>)[0] ?? "?"
    : String(pName ?? "?");

  return {
    variantId: data.id,
    productName,
    sku: data.sku,
    stock: data.stock,
  };
}

/** Reconcile stock: returns rows where ledger ≠ cache */
export async function reconcileStock(tenantId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reconcile_stock", { p_tenant_id: tenantId });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Create a new location */
export async function createLocation(params: {
  tenantId: string;
  name: string;
  slug: string;
  address?: string;
  isOnlineDefault?: boolean;
}): Promise<Location> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("locations")
    .insert({
      tenant_id: params.tenantId,
      name: params.name,
      slug: params.slug,
      address: params.address ?? null,
      is_online_default: params.isOnlineDefault ?? false,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return {
    id: data.id,
    tenantId: data.tenant_id,
    name: data.name,
    slug: data.slug,
    address: data.address,
    isOnlineDefault: data.is_online_default,
    isActive: data.is_active,
    createdAt: data.created_at,
  };
}

/** Get stock valuation: total value = sum(stock × avg_cost) per location */
export async function getStockValuation(tenantId: string): Promise<{
  totalMillimes: number;
  byLocation: { locationId: string; locationName: string; totalMillimes: number }[];
}> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stock_levels")
    .select("stock, location_id, variant_id, locations(name), product_variants(avg_cost_millimes)")
    .eq("tenant_id", tenantId)
    .gt("stock", 0);

  if (error) throw new Error(error.message);

  const byLoc: Record<string, { name: string; total: number }> = {};
  let grand = 0;

  for (const r of data ?? []) {
    const avg = (r.product_variants as unknown as { avg_cost_millimes: number } | null)?.avg_cost_millimes ?? 0;
    const loc = r.locations as unknown as { name: string } | null;
    const val = r.stock * avg;
    grand += val;
    if (!byLoc[r.location_id]) byLoc[r.location_id] = { name: loc?.name ?? "", total: 0 };
    byLoc[r.location_id].total += val;
  }

  return {
    totalMillimes: grand,
    byLocation: Object.entries(byLoc).map(([locationId, v]) => ({
      locationId,
      locationName: v.name,
      totalMillimes: v.total,
    })),
  };
}

