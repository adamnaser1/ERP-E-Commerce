"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";

const settingsSchema = z.object({
  enabled: z.boolean(),
  pointsPerDinar: z.coerce.number().int().min(0).max(100),
  millimesPerPoint: z.coerce.number().int().min(1).max(10000),
  minRedeemPoints: z.coerce.number().int().min(1).max(10000),
  maxDiscountPercent: z.coerce.number().int().min(5).max(100),
});

export async function saveLoyaltySettingsAction(formData: FormData) {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);

  const parsed = settingsSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    pointsPerDinar: formData.get("pointsPerDinar"),
    millimesPerPoint: formData.get("millimesPerPoint"),
    minRedeemPoints: formData.get("minRedeemPoints"),
    maxDiscountPercent: formData.get("maxDiscountPercent"),
  });

  if (!parsed.success) return;

  await supabase.from("loyalty_settings").upsert({
    tenant_id: tenant.id,
    enabled: parsed.data.enabled,
    points_per_dinar: parsed.data.pointsPerDinar,
    millimes_per_point: parsed.data.millimesPerPoint,
    min_redeem_points: parsed.data.minRedeemPoints,
    max_discount_percent: parsed.data.maxDiscountPercent,
    updated_at: new Date().toISOString(),
  });

  revalidatePath(`/${locale}/admin/customers/loyalty`);
}
