"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { FONTS, slideSchema } from "@/lib/theme";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Code hexadécimal à 6 caractères requis (ex: #1F3A5F)");

const customizationSchema = z.object({
  logoUrl: z.string().max(2000).nullable().optional(),
  faviconUrl: z.string().max(2000).nullable().optional(),
  colors: z.object({
    primary: hexColor,
    secondary: hexColor,
    accent: hexColor,
    background: hexColor,
    surface: hexColor,
    text: hexColor,
  }),
  fonts: z.object({
    heading: z.enum(FONTS),
    body: z.enum(FONTS),
  }),
  radius: z.enum(["none", "sm", "md", "lg", "full"]),
  motion: z.enum(["none", "subtle", "rich"]),
  effects3d: z.boolean(),
  shopTypes: z.array(z.string()).min(1).max(9).optional(),
  cardAspect: z.enum(["portrait", "square", "landscape"]).optional(),
  slides: z.array(slideSchema).optional(),
  ticker: z.array(z.string().trim().min(1).max(200)).optional(),
});

export type CustomizationResult =
  | { ok: true }
  | { ok: false; error: "validation" | "unauthorized" | "save_failed"; details?: string };

export async function saveCustomizationAction(input: unknown): Promise<CustomizationResult> {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = customizationSchema.safeParse(input);
  if (!parsed.success) {
    console.error("Customization validation failed:", parsed.error.format());
    return { ok: false, error: "validation", details: parsed.error.issues[0]?.message };
  }

  const d = parsed.data;

  const tokens = {
    colors: d.colors,
    fonts: d.fonts,
    radius: d.radius,
    motion: d.motion,
    effects3d: d.effects3d,
    shopTypes: d.shopTypes && d.shopTypes.length > 0 ? d.shopTypes : ["fashion"],
    cardAspect: d.cardAspect ?? "portrait",
    slides: d.slides ?? [],
    ticker: d.ticker ?? [],
  };

  const adminClient = createAdminClient();

  const { error } = await adminClient
    .from("tenant_themes")
    .upsert(
      {
        tenant_id: tenant.id,
        logo_url: d.logoUrl ? d.logoUrl.trim() : null,
        favicon_url: d.faviconUrl ? d.faviconUrl.trim() : null,
        tokens,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id" }
    );

  if (error) {
    console.error("Failed to save customization in tenant_themes:", error);
    return { ok: false, error: "save_failed", details: error.message };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "theme.update",
    entity: "tenant_themes",
    entityId: tenant.id,
    diff: { colors: d.colors, slidesCount: d.slides?.length, tickerCount: d.ticker?.length },
  });

  revalidatePath("/", "layout");
  revalidatePath("/[locale]", "layout");
  revalidatePath("/[locale]/(shop)", "layout");

  return { ok: true };
}

