"use server";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { placeOrderFor } from "@/lib/checkout";

export type ManualOrderResult =
  | { ok: true; orderId: string }
  | {
      ok: false;
      error:
        | "validation"
        | "out_of_stock"
        | "unavailable"
        | "invalid_promo"
        | "failed"
        | "unknown_shop"
        | "invalid_payment_creds"
        | "payment_failed";
    };

/** Phone/walk-in orders go through the SAME secure database function as web orders. */
export async function createManualOrderAction(input: unknown): Promise<ManualOrderResult> {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]); // tenant comes from the verified session
  const res = await placeOrderFor(tenant.id, { ...(input as object), paymentMethod: "cod" });
  if (!res.ok) return res;
  await logAudit({ tenantId: tenant.id, actorId: userId, action: "order.manual_create", entity: "order", entityId: res.orderId, diff: { number: res.orderNumber } });
  return { ok: true, orderId: res.orderId };
}
