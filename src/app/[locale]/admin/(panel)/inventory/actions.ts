"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import {
  recordStockMovement,
  transferStock,
  createLocation,
  type StockMovementKind,
} from "@/lib/erp/inventory";
import {
  createStocktakeSession,
  recordStocktakeCount,
  closeStocktake,
} from "@/lib/erp/stocktake";
import { createAdminClient } from "@/lib/supabase/admin";

export async function createLocationAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const name = z.string().trim().min(2).max(100).parse(formData.get("name"));
  const slug = z.string().trim().min(2).max(100).parse(formData.get("slug"));
  const address = z.string().trim().max(300).optional().parse(formData.get("address") || undefined);
  const isOnlineDefault = formData.get("isOnlineDefault") === "true";

  const loc = await createLocation({
    tenantId: tenant.id,
    name,
    slug,
    address,
    isOnlineDefault,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "location.create",
    entity: "location",
    entityId: loc.id,
    diff: { name, slug, isOnlineDefault },
  });

  revalidatePath("/admin/inventory");
  return { ok: true, location: loc };
}

export async function recordAdjustmentAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const variantId = z.string().uuid().parse(formData.get("variantId"));
  const locationId = z.string().uuid().parse(formData.get("locationId"));
  const qtyDelta = z.coerce.number().int().refine((n) => n !== 0, "Le delta ne peut pas être 0").parse(formData.get("qtyDelta"));
  const reason = z.string().trim().min(3, "La raison est obligatoire (au moins 3 caractères)").max(500).parse(formData.get("reason"));
  const kind = z.enum(["adjustment", "loss", "initial"]).parse(formData.get("kind") || "adjustment");

  const movementId = await recordStockMovement({
    tenantId: tenant.id,
    variantId,
    locationId,
    qtyDelta,
    kind: kind as StockMovementKind,
    reason,
    actorId: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: `stock.${kind}`,
    entity: "variant",
    entityId: variantId,
    diff: { locationId, qtyDelta, reason, movementId },
  });

  revalidatePath("/admin/inventory");
  return { ok: true, movementId };
}

export async function transferStockAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const variantId = z.string().uuid().parse(formData.get("variantId"));
  const fromLocationId = z.string().uuid().parse(formData.get("fromLocationId"));
  const toLocationId = z.string().uuid().parse(formData.get("toLocationId"));
  const qty = z.coerce.number().int().positive("La quantité doit être supérieure à 0").parse(formData.get("qty"));
  const reason = z.string().trim().min(3, "La raison est obligatoire").max(500).parse(formData.get("reason"));

  if (fromLocationId === toLocationId) {
    throw new Error("L'emplacement source et destination doivent être différents");
  }

  await transferStock({
    tenantId: tenant.id,
    variantId,
    fromLocationId,
    toLocationId,
    qty,
    reason,
    actorId: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "stock.transfer",
    entity: "variant",
    entityId: variantId,
    diff: { fromLocationId, toLocationId, qty, reason },
  });

  revalidatePath("/admin/inventory");
  return { ok: true };
}

export async function updateVariantBarcodeAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const variantId = z.string().uuid().parse(formData.get("variantId"));
  const barcode = z.string().trim().max(100).optional().parse(formData.get("barcode") || undefined);
  const reorderLevel = z.coerce.number().int().min(0).parse(formData.get("reorderLevel") ?? 5);
  const reorderQty = z.coerce.number().int().min(1).parse(formData.get("reorderQty") ?? 10);
  const avgCostMillimes = z.coerce.number().int().min(0).optional().parse(formData.get("avgCostMillimes") ? Number(formData.get("avgCostMillimes")) : undefined);

  const admin = createAdminClient();
  const updateData: Record<string, unknown> = {
    barcode: barcode || null,
    reorder_level: reorderLevel,
    reorder_qty: reorderQty,
  };
  if (avgCostMillimes !== undefined) {
    updateData.avg_cost_millimes = avgCostMillimes;
  }

  const { error } = await admin
    .from("product_variants")
    .update(updateData)
    .eq("id", variantId)
    .eq("tenant_id", tenant.id);

  if (error) {
    if (error.code === "23505") {
      throw new Error("Ce code-barres est déjà utilisé par une autre variante");
    }
    throw new Error(error.message);
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "variant.inventory_config",
    entity: "variant",
    entityId: variantId,
    diff: { barcode, reorderLevel, reorderQty, avgCostMillimes },
  });

  revalidatePath("/admin/inventory");
  return { ok: true };
}

export async function createStocktakeSessionAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const locationId = z.string().uuid().parse(formData.get("locationId"));
  const name = z.string().trim().min(2).max(100).parse(formData.get("name"));

  const session = await createStocktakeSession({
    tenantId: tenant.id,
    locationId,
    name,
    openedBy: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "stocktake.create",
    entity: "stocktake_session",
    entityId: session.id,
    diff: { locationId, name },
  });

  revalidatePath("/admin/inventory/stocktake");
  return { ok: true, session };
}

export async function recordStocktakeCountAction(formData: FormData) {
  const { userId } = await requireAdmin(["owner", "admin", "staff"]);
  const sessionId = z.string().uuid().parse(formData.get("sessionId"));
  const variantId = z.string().uuid().parse(formData.get("variantId"));
  const countedQty = z.coerce.number().int().min(0).parse(formData.get("countedQty"));
  const note = z.string().trim().max(300).optional().parse(formData.get("note") || undefined);

  const count = await recordStocktakeCount({
    sessionId,
    variantId,
    countedQty,
    note,
    countedBy: userId,
  });

  revalidatePath(`/admin/inventory/stocktake/${sessionId}`);
  return { ok: true, count };
}

export async function closeStocktakeAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const sessionId = z.string().uuid().parse(formData.get("sessionId"));

  const adjustmentsCount = await closeStocktake({
    sessionId,
    actorId: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "stocktake.close",
    entity: "stocktake_session",
    entityId: sessionId,
    diff: { adjustmentsCount },
  });

  revalidatePath("/admin/inventory");
  revalidatePath("/admin/inventory/stocktake");
  return { ok: true, adjustmentsCount };
}

export async function toggleNegativeStockAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const allowNegative = formData.get("allowNegative") === "true";

  const admin = createAdminClient();
  const { error } = await admin
    .from("tenants")
    .update({ allow_negative_stock: allowNegative })
    .eq("id", tenant.id);

  if (error) throw new Error(error.message);

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "tenant.update_stock_setting",
    entity: "tenant",
    entityId: tenant.id,
    diff: { allow_negative_stock: allowNegative },
  });

  revalidatePath("/admin/inventory");
  return { ok: true, allowNegative };
}

