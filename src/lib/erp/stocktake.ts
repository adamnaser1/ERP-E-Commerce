import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export interface StocktakeSession {
  id: string;
  tenantId: string;
  locationId: string;
  name: string;
  status: "open" | "closed";
  openedBy: string | null;
  closedBy: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface StocktakeCount {
  id: string;
  sessionId: string;
  variantId: string;
  countedQty: number;
  note: string | null;
  countedBy: string | null;
  countedAt: string;
}

export interface StocktakeDiff {
  variantId: string;
  productName: string;
  sku: string | null;
  systemQty: number;
  countedQty: number;
  delta: number;
  avgCostMillimes: number;
  valueDeltaMillimes: number;
}

/** Create a new stocktake session */
export async function createStocktakeSession(params: {
  tenantId: string;
  locationId: string;
  name: string;
  openedBy: string;
}): Promise<StocktakeSession> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stocktake_sessions")
    .insert({
      tenant_id: params.tenantId,
      location_id: params.locationId,
      name: params.name,
      opened_by: params.openedBy,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapSession(data);
}

/** Upsert a count for a variant in a session */
export async function recordStocktakeCount(params: {
  sessionId: string;
  variantId: string;
  countedQty: number;
  note?: string;
  countedBy: string;
}): Promise<StocktakeCount> {
  const admin = createAdminClient();

  // Check session is open
  const { data: sess } = await admin
    .from("stocktake_sessions")
    .select("status")
    .eq("id", params.sessionId)
    .single();
  if (sess?.status !== "open") throw new Error("session_not_open");

  const { data, error } = await admin
    .from("stocktake_counts")
    .upsert({
      session_id: params.sessionId,
      variant_id: params.variantId,
      counted_qty: params.countedQty,
      note: params.note ?? null,
      counted_by: params.countedBy,
      counted_at: new Date().toISOString(),
    }, { onConflict: "session_id,variant_id" })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapCount(data);
}

/** Get stocktake diff report (before closing) */
export async function getStocktakeDiff(sessionId: string): Promise<StocktakeDiff[]> {
  const admin = createAdminClient();

  const { data: sess, error: sessErr } = await admin
    .from("stocktake_sessions")
    .select("location_id, tenant_id")
    .eq("id", sessionId)
    .single();
  if (sessErr || !sess) throw new Error("session not found");

  const { data: counts, error: cErr } = await admin
    .from("stocktake_counts")
    .select("variant_id, counted_qty, product_variants!inner(sku, avg_cost_millimes, products!inner(name))")
    .eq("session_id", sessionId);
  if (cErr) throw new Error(cErr.message);

  const { data: levels, error: lErr } = await admin
    .from("stock_levels")
    .select("variant_id, stock")
    .eq("location_id", sess.location_id);
  if (lErr) throw new Error(lErr.message);

  const levelMap: Record<string, number> = {};
  for (const l of levels ?? []) levelMap[l.variant_id] = l.stock;

  return (counts ?? []).map((c) => {
    const pv = c.product_variants as unknown as {
      sku: string | null;
      avg_cost_millimes: number;
      products: { name: unknown };
    } | null;
    const pName = pv?.products?.name;
    const productName = typeof pName === "object" && pName !== null
      ? Object.values(pName as Record<string, string>)[0] ?? "?"
      : String(pName ?? "?");
    const systemQty = levelMap[c.variant_id] ?? 0;
    const delta = c.counted_qty - systemQty;
    const avgCost = pv?.avg_cost_millimes ?? 0;

    return {
      variantId: c.variant_id,
      productName,
      sku: pv?.sku ?? null,
      systemQty,
      countedQty: c.counted_qty,
      delta,
      avgCostMillimes: avgCost,
      valueDeltaMillimes: delta * avgCost,
    };
  }).filter((d) => d.delta !== 0);
}

/** Close a stocktake session and generate adjustment movements */
export async function closeStocktake(params: {
  sessionId: string;
  actorId: string;
}): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("close_stocktake", {
    p_session_id: params.sessionId,
    p_actor_id: params.actorId,
  });
  if (error) throw new Error(error.message);
  return data as number;
}

/** List stocktake sessions for a tenant */
export async function listStocktakeSessions(tenantId: string): Promise<StocktakeSession[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stocktake_sessions")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("opened_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapSession);
}

/** Get counts for a session */
export async function getStocktakeCounts(sessionId: string): Promise<StocktakeCount[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stocktake_counts")
    .select("*")
    .eq("session_id", sessionId)
    .order("counted_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapCount);
}

function mapSession(r: Record<string, unknown>): StocktakeSession {
  return {
    id: r.id as string,
    tenantId: r.tenant_id as string,
    locationId: r.location_id as string,
    name: r.name as string,
    status: r.status as "open" | "closed",
    openedBy: (r.opened_by as string) ?? null,
    closedBy: (r.closed_by as string) ?? null,
    openedAt: r.opened_at as string,
    closedAt: (r.closed_at as string) ?? null,
  };
}

function mapCount(r: Record<string, unknown>): StocktakeCount {
  return {
    id: r.id as string,
    sessionId: r.session_id as string,
    variantId: r.variant_id as string,
    countedQty: r.counted_qty as number,
    note: (r.note as string) ?? null,
    countedBy: (r.counted_by as string) ?? null,
    countedAt: r.counted_at as string,
  };
}

