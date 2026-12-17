"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";

export async function markStockAlertNotifiedAction(formData: FormData) {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) return;

  await supabase
    .from("stock_alerts")
    .update({ status: "notified", notified_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  revalidatePath(`/${locale}/admin/products/stock-alerts`);
  revalidatePath(`/${locale}/admin/products`);
}

export async function deleteStockAlertAction(formData: FormData) {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) return;

  await supabase
    .from("stock_alerts")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  revalidatePath(`/${locale}/admin/products/stock-alerts`);
  revalidatePath(`/${locale}/admin/products`);
}
