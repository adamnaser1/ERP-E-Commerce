"use server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { parseMillimes } from "@/lib/money";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/),
  type: z.enum(["percent", "fixed"]),
  value: z.string().trim(),
  startsAt: date.or(z.literal("")),
  endsAt: date.or(z.literal("")),
  usageLimit: z.number().int().min(1).max(1_000_000).nullable(),
});

export type PromoResult = { ok: true } | { ok: false; error: "validation" | "code_taken" | "failed" };

export async function createPromoAction(input: unknown): Promise<PromoResult> {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;

  let value: number | null;
  if (d.type === "percent") value = /^\d{1,3}$/.test(d.value) ? Number(d.value) : null;
  else value = parseMillimes(d.value);
  if (!value || value <= 0 || (d.type === "percent" && value > 100)) return { ok: false, error: "validation" };
  if (d.startsAt && d.endsAt && d.startsAt > d.endsAt) return { ok: false, error: "validation" };

  // Tunisia is UTC+1 all year.
  const { error } = await supabase.from("promotions").insert({
    tenant_id: tenant.id, code: d.code, type: d.type, value,
    starts_at: d.startsAt ? `${d.startsAt}T00:00:00+01:00` : null,
    ends_at: d.endsAt ? `${d.endsAt}T23:59:59+01:00` : null,
    usage_limit: d.usageLimit,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "code_taken" };
    console.error("create promo failed", error.message);
    return { ok: false, error: "failed" };
  }
  await logAudit({ tenantId: tenant.id, actorId: userId, action: "promo.create", entity: "promotion", diff: { code: d.code, type: d.type, value } });
  return { ok: true };
}

export async function togglePromoAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const id = z.string().uuid().parse(formData.get("id"));
  const active = formData.get("active") === "1";
  const { error } = await supabase.from("promotions").update({ is_active: active }).eq("id", id).eq("tenant_id", tenant.id);
  if (!error) await logAudit({ tenantId: tenant.id, actorId: userId, action: active ? "promo.enable" : "promo.disable", entity: "promotion", entityId: id });
  return redirect({ href: "/admin/promotions", locale });
}

export async function deletePromoAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const id = z.string().uuid().parse(formData.get("id"));
  const { error } = await supabase.from("promotions").delete().eq("id", id).eq("tenant_id", tenant.id);
  if (!error) await logAudit({ tenantId: tenant.id, actorId: userId, action: "promo.delete", entity: "promotion", entityId: id });
  return redirect({ href: "/admin/promotions", locale });
}
