"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";

const settingsSchema = z.object({
  notify_order_created: z.boolean(),
  notify_order_confirmed: z.boolean(),
  notify_order_shipped: z.boolean(),
  notify_order_delivered: z.boolean(),
  notify_order_cancelled: z.boolean(),
  notify_owner_new_order: z.boolean(),
  notify_owner_low_stock: z.boolean(),
  notify_owner_payment_failed: z.boolean(),
  owner_email: z.string().email().optional().or(z.literal("")),
  owner_phone: z.string().max(20).optional().or(z.literal("")),
  low_stock_threshold: z.number().int().min(0).max(1000),
  whatsapp_enabled: z.boolean(),
  email_enabled: z.boolean(),
});

export async function updateNotificationSettingsAction(input: unknown) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const admin = createAdminClient();
  const d = parsed.data;

  const { error } = await admin.from("tenant_notification_settings").upsert({
    tenant_id: tenant.id,
    notify_order_created: d.notify_order_created,
    notify_order_confirmed: d.notify_order_confirmed,
    notify_order_shipped: d.notify_order_shipped,
    notify_order_delivered: d.notify_order_delivered,
    notify_order_cancelled: d.notify_order_cancelled,
    notify_owner_new_order: d.notify_owner_new_order,
    notify_owner_low_stock: d.notify_owner_low_stock,
    notify_owner_payment_failed: d.notify_owner_payment_failed,
    owner_email: d.owner_email || null,
    owner_phone: d.owner_phone || null,
    low_stock_threshold: d.low_stock_threshold,
    whatsapp_enabled: d.whatsapp_enabled,
    email_enabled: d.email_enabled,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "notification_settings.update",
    entity: "tenant_notification_settings",
    entityId: tenant.id,
    diff: d,
  });

  revalidatePath("/admin/notifications");
  return { ok: true };
}

export async function retryNotificationAction(notificationId: string) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const idParsed = z.string().uuid().safeParse(notificationId);
  if (!idParsed.success) return { ok: false, error: "invalid_id" };

  const admin = createAdminClient();

  const { error } = await admin
    .from("notification_outbox")
    .update({
      status: "pending",
      attempts: 0,
      next_attempt_at: new Date().toISOString(),
      error: null,
    })
    .eq("tenant_id", tenant.id)
    .eq("id", notificationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "notification.retry",
    entity: "notification_outbox",
    entityId: notificationId,
  });

  revalidatePath("/admin/notifications");
  return { ok: true };
}

