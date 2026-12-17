"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";

export async function markAbandonedRemindedAction(formData: FormData) {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) return;

  await supabase
    .from("abandoned_carts")
    .update({ status: "reminded", reminded_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  revalidatePath(`/${locale}/admin/orders/abandoned`);
}

export async function deleteAbandonedCartAction(formData: FormData) {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) return;

  await supabase
    .from("abandoned_carts")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  revalidatePath(`/${locale}/admin/orders/abandoned`);
}
