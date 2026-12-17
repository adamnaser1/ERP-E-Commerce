"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { parseMillimes } from "@/lib/money";
import { GOVERNORATES } from "@/lib/shop/governorates";

const ALLOWED_GOVS = GOVERNORATES.map((g) => g.fr);

const zoneInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100),
  nameAr: z.string().trim().max(100).optional(),
  governorates: z.array(z.string().refine((g) => ALLOWED_GOVS.includes(g), "Gouvernorat invalide")).min(1, "Au moins un gouvernorat requis"),
  feeTnd: z.string().transform((val, ctx) => {
    const m = parseMillimes(val);
    if (m === null || m < 0 || m > 1_000_000) {
      ctx.addIssue({ code: "custom", message: "Tarif de livraison invalide (max 1000 DT)" });
      return z.NEVER;
    }
    return m;
  }),
  freeOverTnd: z.string().transform((val, ctx) => {
    if (!val || val.trim() === "") return null;
    const m = parseMillimes(val);
    if (m === null || m < 0 || m > 10_000_000) {
      ctx.addIssue({ code: "custom", message: "Seuil de gratuité invalide" });
      return z.NEVER;
    }
    return m;
  }),
  estimatedDelivery: z.string().trim().min(2).max(60).default("24h - 48h"),
  estimatedDeliveryAr: z.string().trim().max(60).default("24 - 48 ساعة"),
  isActive: z.boolean().default(true),
  position: z.number().int().min(0).max(100).default(0),
});

export interface ShippingZoneItem {
  id: string;
  tenantId: string;
  name: string;
  nameAr: string | null;
  governorates: string[];
  feeMillimes: number;
  freeShippingOverMillimes: number | null;
  estimatedDelivery: string;
  estimatedDeliveryAr: string;
  isActive: boolean;
  position: number;
}

export async function getShippingZonesAction(): Promise<{ zones: ShippingZoneItem[] }> {
  const { supabase, tenant } = await requireAdmin(["owner", "admin", "staff", "accountant"]);

  const { data, error } = await supabase
    .from("shipping_zones")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to fetch shipping zones:", error.message);
    return { zones: [] };
  }

  const zones: ShippingZoneItem[] = (data ?? []).map((z: any) => ({
    id: z.id,
    tenantId: z.tenant_id,
    name: z.name,
    nameAr: z.name_ar,
    governorates: z.governorates || [],
    feeMillimes: Number(z.fee_millimes),
    freeShippingOverMillimes: z.free_shipping_over_millimes != null ? Number(z.free_shipping_over_millimes) : null,
    estimatedDelivery: z.estimated_delivery,
    estimatedDeliveryAr: z.estimated_delivery_ar,
    isActive: Boolean(z.is_active),
    position: Number(z.position) || 0,
  }));

  return { zones };
}

export async function saveShippingZoneAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);

  const parsed = zoneInputSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Données invalides";
    return { ok: false, error: msg };
  }

  const d = parsed.data;

  const row = {
    tenant_id: tenant.id,
    name: d.name,
    name_ar: d.nameAr || null,
    governorates: d.governorates,
    fee_millimes: d.feeTnd,
    free_shipping_over_millimes: d.freeOverTnd,
    estimated_delivery: d.estimatedDelivery,
    estimated_delivery_ar: d.estimatedDeliveryAr,
    is_active: d.isActive,
    position: d.position,
    updated_at: new Date().toISOString(),
  };

  if (d.id) {
    const { error } = await supabase
      .from("shipping_zones")
      .update(row)
      .eq("id", d.id)
      .eq("tenant_id", tenant.id);

    if (error) {
      console.error("Failed to update shipping zone:", error.message);
      return { ok: false, error: "Erreur lors de la mise à jour de la zone" };
    }

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "shipping_zone.update",
      entity: "shipping_zone",
      entityId: d.id,
      diff: { name: d.name, fee: d.feeTnd, govs: d.governorates },
    });
  } else {
    const { data: inserted, error } = await supabase
      .from("shipping_zones")
      .insert(row)
      .select("id")
      .single();

    if (error) {
      console.error("Failed to insert shipping zone:", error.message);
      return { ok: false, error: "Erreur lors de la création de la zone" };
    }

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "shipping_zone.create",
      entity: "shipping_zone",
      entityId: inserted.id,
      diff: { name: d.name, fee: d.feeTnd, govs: d.governorates },
    });
  }

  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  revalidatePath("/cart");
  return { ok: true };
}

export async function deleteShippingZoneAction(zoneId: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);

  const id = z.string().uuid().parse(zoneId);

  const { error } = await supabase
    .from("shipping_zones")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  if (error) {
    console.error("Failed to delete shipping zone:", error.message);
    return { ok: false, error: "Erreur lors de la suppression" };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "shipping_zone.delete",
    entity: "shipping_zone",
    entityId: id,
  });

  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  return { ok: true };
}

export async function toggleShippingZoneAction(zoneId: string, isActive: boolean): Promise<{ ok: boolean }> {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const id = z.string().uuid().parse(zoneId);

  await supabase
    .from("shipping_zones")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "shipping_zone.toggle",
    entity: "shipping_zone",
    entityId: id,
    diff: { is_active: isActive },
  });

  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  return { ok: true };
}

