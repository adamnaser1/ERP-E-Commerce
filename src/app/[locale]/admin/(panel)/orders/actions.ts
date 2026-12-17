"use server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";

const KNOWN = ["invalid_transition", "forbidden", "reason_required", "not_found"];
const back = (id: string, error?: string) => `/admin/orders/${id}${error ? `?error=${error}` : ""}`;
const mapError = (m: string) => (KNOWN.includes(m) ? m : "failed");

export async function advanceOrderAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(); // staff may advance orders
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const to = z.enum(["confirmed", "shipped", "delivered"]).parse(formData.get("to"));

  const { error } = await supabase.rpc("advance_order", { p_tenant: tenant.id, p_order: orderId, p_to: to });
  if (error) return redirect({ href: back(orderId, mapError(error.message)), locale });

  // Trigger lifecycle notification for order status advance
  try {
    const { triggerOrderLifecycleNotifications } = await import("@/lib/notifications/outbox");
    const eventMap: Record<string, "order_confirmed" | "order_shipped" | "order_delivered"> = {
      confirmed: "order_confirmed",
      shipped: "order_shipped",
      delivered: "order_delivered",
    };
    if (eventMap[to]) {
      await triggerOrderLifecycleNotifications({ tenantId: tenant.id, orderId, event: eventMap[to] });
    }
  } catch (e) {
    console.error("Failed to enqueue status notification:", e);
  }

  await logAudit({ tenantId: tenant.id, actorId: userId, action: `order.${to}`, entity: "order", entityId: orderId });
  return redirect({ href: back(orderId), locale });
}

export async function cancelOrderAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const kind = z.enum(["cancelled", "returned"]).parse(formData.get("kind"));
  const reason = z.string().trim().min(3).max(500).safeParse(formData.get("reason"));
  if (!reason.success) return redirect({ href: back(orderId, "reason_required"), locale });

  const { error } = await supabase.rpc("cancel_order", {
    p_tenant: tenant.id, p_order: orderId, p_reason: reason.data, p_kind: kind,
  });
  if (error) return redirect({ href: back(orderId, mapError(error.message)), locale });

  // Trigger notification if cancelled
  if (kind === "cancelled") {
    try {
      const { triggerOrderLifecycleNotifications } = await import("@/lib/notifications/outbox");
      await triggerOrderLifecycleNotifications({
        tenantId: tenant.id,
        orderId,
        event: "order_cancelled",
        cancelReason: reason.data,
      });
    } catch (e) {
      console.error("Failed to enqueue cancellation notification:", e);
    }
  }

  await logAudit({ tenantId: tenant.id, actorId: userId, action: `order.${kind}`, entity: "order", entityId: orderId, diff: { reason: reason.data } });
  return redirect({ href: back(orderId), locale });
}

const INVOICE_ERRORS = ["seller_incomplete", "invalid_status", "forbidden", "not_found"];

export async function issueInvoiceAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const page = `/admin/orders/${orderId}/invoice`;

  const { data, error } = await supabase.rpc("issue_invoice", { p_tenant: tenant.id, p_order: orderId });
  if (error) return redirect({ href: `${page}?error=${INVOICE_ERRORS.includes(error.message) ? error.message : "failed"}`, locale });

  await logAudit({ tenantId: tenant.id, actorId: userId, action: "invoice.issue", entity: "order", entityId: orderId, diff: { number: (data as { number: string }).number } });
  return redirect({ href: page, locale });
}

export async function markPaidOrderAction(formData: FormData) {
  const { tenant, locale } = await requireAdmin(["owner", "admin"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const reason = z.string().trim().min(3).max(300).parse(formData.get("reason"));

  const { markOrderPaidAction } = await import("../settings/paymentActions");
  const res = await markOrderPaidAction({ orderId, reason });
  if (!res.ok) return redirect({ href: back(orderId, "failed"), locale });

  void tenant;
  return redirect({ href: back(orderId), locale });
}

export async function updateOrderTrackingAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));

  const schema = z.object({
    locationName: z.string().trim().min(2).max(160),
    governorate: z.string().trim().max(80).optional().default(""),
    city: z.string().trim().max(100).optional().default(""),
    courierName: z.string().trim().max(100).optional().default(""),
    trackingCode: z.string().trim().max(100).optional().default(""),
    statusNote: z.string().trim().max(300).optional().default(""),
  });

  const parsed = schema.safeParse({
    locationName: formData.get("locationName"),
    governorate: formData.get("governorate") ?? "",
    city: formData.get("city") ?? "",
    courierName: formData.get("courierName") ?? "",
    trackingCode: formData.get("trackingCode") ?? "",
    statusNote: formData.get("statusNote") ?? "",
  });

  if (!parsed.success) return redirect({ href: back(orderId, "failed"), locale });

  const { GOVERNORATE_COORDS } = await import("@/lib/shop/governorates");
  const coords = parsed.data.governorate ? GOVERNORATE_COORDS[parsed.data.governorate] : undefined;
  const now = new Date().toISOString();

  await supabase
    .from("orders")
    .update({
      current_location: parsed.data.locationName,
      current_governorate: parsed.data.governorate || null,
      current_city: parsed.data.city || null,
      current_lat: coords?.lat ?? null,
      current_lng: coords?.lng ?? null,
      courier_name: parsed.data.courierName || null,
      tracking_code: parsed.data.trackingCode || null,
      location_updated_at: now,
    })
    .eq("id", orderId)
    .eq("tenant_id", tenant.id);

  await supabase.from("order_tracking_events").insert({
    tenant_id: tenant.id,
    order_id: orderId,
    location_name: parsed.data.locationName,
    governorate: parsed.data.governorate || null,
    city: parsed.data.city || null,
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    courier_name: parsed.data.courierName || null,
    tracking_code: parsed.data.trackingCode || null,
    status_note: parsed.data.statusNote || null,
    created_by: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "order.tracking_update",
    entity: "order",
    entityId: orderId,
    diff: { location: parsed.data.locationName, governorate: parsed.data.governorate },
  });

  return redirect({ href: back(orderId), locale });
}
