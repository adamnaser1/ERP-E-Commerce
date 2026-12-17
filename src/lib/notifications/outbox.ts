import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { NotificationEvent, NotificationChannel, NotificationPayload } from "./types";

interface EnqueueInput {
  tenantId: string;
  event: NotificationEvent;
  channel: NotificationChannel;
  recipient: string;
  idempotencyKey: string;
  payload: NotificationPayload;
}

/**
 * Enqueue a single notification into the transactional outbox table.
 * Idempotent: If the idempotencyKey already exists, skips inserting and returns queued: false.
 */
export async function enqueueNotification(input: EnqueueInput): Promise<{ queued: boolean; error?: string }> {
  const { tenantId, event, channel, recipient, idempotencyKey, payload } = input;

  if (!recipient || recipient.trim().length === 0) {
    return { queued: false, error: "missing_recipient" };
  }

  const admin = createAdminClient();

  // Insert into notification_outbox with ON CONFLICT DO NOTHING for idempotency
  const { error } = await admin.from("notification_outbox").insert({
    tenant_id: tenantId,
    event,
    channel,
    recipient: recipient.trim(),
    idempotency_key: idempotencyKey,
    payload: payload as any,
    status: "pending",
  });

  if (error) {
    // If unique constraint violation on idempotency_key, it was already enqueued
    if (error.code === "23505") {
      return { queued: false, error: "duplicate_idempotency" };
    }
    console.error("Failed to enqueue notification:", error.message);
    return { queued: false, error: error.message };
  }

  return { queued: true };
}

/**
 * Trigger lifecycle notifications for an order event (e.g. order_created, order_confirmed, order_shipped, etc.).
 * Dispatches to both Customer (Email & WhatsApp) and Shop Owner according to tenant settings.
 */
export async function triggerOrderLifecycleNotifications(params: {
  tenantId: string;
  orderId: string;
  event: NotificationEvent;
  cancelReason?: string;
  customTrackingUrl?: string;
}) {
  const { tenantId, orderId, event, cancelReason, customTrackingUrl } = params;
  const admin = createAdminClient();

  // 1. Fetch order details
  const { data: order } = await admin
    .from("orders")
    .select(`
      id,
      order_number,
      total_millimes,
      status,
      shipping_address,
      created_at,
      order_items ( id, name_snapshot, quantity )
    `)
    .eq("tenant_id", tenantId)
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return;

  // 2. Fetch tenant notification settings
  const { data: settings } = await admin
    .from("tenant_notification_settings")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const address = (order.shipping_address as Record<string, any>) || {};
  const customerName = address.name || "Client";
  const customerPhone = address.phone || "";
  const customerEmail = address.email || null;
  const items = (order.order_items as Array<{ name_snapshot: string; quantity: number }>) || [];
  const itemsSummary = items.map((i) => `${i.quantity}x ${i.name_snapshot}`).join(", ");
  const trackingUrl = customTrackingUrl || `/order-tracking?order=${order.order_number}&phone=${encodeURIComponent(customerPhone)}`;

  const orderPayload = {
    orderId: order.id,
    orderNumber: order.order_number,
    totalMillimes: order.total_millimes,
    customerName,
    customerPhone,
    customerEmail,
    locale: "fr" as const,
    itemsCount: items.reduce((sum, i) => sum + i.quantity, 0),
    itemsSummary,
    trackingUrl,
    cancelReason,
    status: order.status,
  };

  // A. Customer Notifications
  const shouldNotifyCustomer =
    (event === "order_created" && (settings?.notify_order_created ?? true)) ||
    (event === "order_confirmed" && (settings?.notify_order_confirmed ?? true)) ||
    (event === "order_shipped" && (settings?.notify_order_shipped ?? true)) ||
    (event === "order_delivered" && (settings?.notify_order_delivered ?? true)) ||
    (event === "order_cancelled" && (settings?.notify_order_cancelled ?? true));

  if (shouldNotifyCustomer) {
    // 1. Email to customer (if email present and email channel enabled)
    if (customerEmail && (settings?.email_enabled ?? true)) {
      await enqueueNotification({
        tenantId,
        event,
        channel: "email",
        recipient: customerEmail,
        idempotencyKey: `${tenantId}:${order.id}:${event}:email:${customerEmail}`,
        payload: orderPayload,
      });
    }

    // 2. WhatsApp message to customer (if phone present and whatsapp enabled)
    if (customerPhone && (settings?.whatsapp_enabled ?? true)) {
      await enqueueNotification({
        tenantId,
        event,
        channel: "whatsapp",
        recipient: customerPhone,
        idempotencyKey: `${tenantId}:${order.id}:${event}:whatsapp:${customerPhone}`,
        payload: orderPayload,
      });
    }
  }

  // B. Shop Owner Notifications
  if (event === "order_created" && (settings?.notify_owner_new_order ?? true)) {
    if (settings?.owner_email) {
      await enqueueNotification({
        tenantId,
        event: "order_created",
        channel: "email",
        recipient: settings.owner_email,
        idempotencyKey: `${tenantId}:${order.id}:owner_alert:email:${settings.owner_email}`,
        payload: {
          ...orderPayload,
          isOwnerAlert: true,
        },
      });
    }
  }
}

/**
 * Trigger low stock alert check for ordered items.
 */
export async function triggerLowStockCheck(tenantId: string, variantIds: string[]) {
  if (!variantIds.length) return;
  const admin = createAdminClient();

  const { data: settings } = await admin
    .from("tenant_notification_settings")
    .select("notify_owner_low_stock, owner_email, low_stock_threshold")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!settings?.notify_owner_low_stock || !settings.owner_email) return;

  const threshold = settings.low_stock_threshold ?? 5;

  const { data: lowVariants } = await admin
    .from("product_variants")
    .select(`
      id,
      sku,
      stock,
      track_stock,
      product:products ( name )
    `)
    .eq("tenant_id", tenantId)
    .in("id", variantIds)
    .eq("track_stock", true)
    .lte("stock", threshold);

  for (const v of lowVariants || []) {
    const pName = typeof (v as any).product?.name === "object"
      ? (v as any).product?.name?.fr || Object.values((v as any).product?.name)[0] || "Produit"
      : (v as any).product?.name || "Produit";

    await enqueueNotification({
      tenantId,
      event: "low_stock",
      channel: "email",
      recipient: settings.owner_email,
      idempotencyKey: `${tenantId}:${v.id}:low_stock:${settings.owner_email}`,
      payload: {
        variantId: v.id,
        productName: pName,
        sku: v.sku,
        currentStock: v.stock,
        threshold,
      },
    });
  }
}

