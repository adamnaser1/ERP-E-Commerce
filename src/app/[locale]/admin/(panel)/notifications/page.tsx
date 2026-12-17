import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { NotificationsClient } from "./NotificationsClient";

export default async function AdminNotificationsPage() {
  const { tenant } = await requireAdmin(["owner", "admin"]);
  const admin = createAdminClient();

  // Fetch recent notifications, tenant settings, and tenant contact info
  const [{ data: notifications }, { data: settings }, { data: tenantRow }] = await Promise.all([
    admin
      .from("notification_outbox")
      .select("id, event, channel, recipient, status, attempts, max_attempts, error, created_at, sent_at")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("tenant_notification_settings")
      .select("*")
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    admin
      .from("tenants")
      .select("email, phone")
      .eq("id", tenant.id)
      .maybeSingle(),
  ]);

  const fallbackSettings = {
    notify_order_created: settings?.notify_order_created ?? true,
    notify_order_confirmed: settings?.notify_order_confirmed ?? true,
    notify_order_shipped: settings?.notify_order_shipped ?? true,
    notify_order_delivered: settings?.notify_order_delivered ?? true,
    notify_order_cancelled: settings?.notify_order_cancelled ?? true,
    notify_owner_new_order: settings?.notify_owner_new_order ?? true,
    notify_owner_low_stock: settings?.notify_owner_low_stock ?? true,
    notify_owner_payment_failed: settings?.notify_owner_payment_failed ?? true,
    owner_email: settings?.owner_email || tenantRow?.email || "",
    owner_phone: settings?.owner_phone || tenantRow?.phone || "",
    low_stock_threshold: settings?.low_stock_threshold ?? 5,
    whatsapp_enabled: settings?.whatsapp_enabled ?? true,
    email_enabled: settings?.email_enabled ?? true,
  };

  return (
    <NotificationsClient
      notifications={(notifications as any[]) || []}
      settings={fallbackSettings}
    />
  );
}
