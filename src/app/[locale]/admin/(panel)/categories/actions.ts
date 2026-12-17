"use server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";

const schema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  parentId: z.string().uuid().nullable(),
  position: z.number().int().min(0).max(9999),
  isActive: z.boolean(),
  name: z.record(z.string(), z.string().trim().max(120)),
  imageUrl: z.string().max(2000).nullable().optional(),
});

export type CategoryResult = { ok: true } | { ok: false; error: "validation" | "slug_taken" | "missing_name" | "invalid_parent" | "save_failed" };

export async function saveCategoryAction(input: unknown): Promise<CategoryResult> {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;

  const name = Object.fromEntries(Object.entries(d.name).filter(([k, v]) => tenant.locales.includes(k) && v));
  if (!name[tenant.default_locale]) return { ok: false, error: "missing_name" };

  // Two levels maximum (category > sub-category), and a category cannot be its own parent.
  if (d.parentId) {
    if (d.parentId === d.id) return { ok: false, error: "invalid_parent" };
    const { data: parent } = await supabase.from("categories").select("parent_id")
      .eq("id", d.parentId).eq("tenant_id", tenant.id).maybeSingle();
    if (!parent || parent.parent_id) return { ok: false, error: "invalid_parent" };
  }

  const row = {
    slug: d.slug,
    name,
    parent_id: d.parentId,
    position: d.position,
    is_active: d.isActive,
    image_url: d.imageUrl ? d.imageUrl.trim() : null,
  };
  const { error } = d.id
    ? await supabase.from("categories").update(row).eq("id", d.id).eq("tenant_id", tenant.id)
    : await supabase.from("categories").insert({ ...row, tenant_id: tenant.id });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "slug_taken" };
    console.error("save category failed", error.code, error.message);
    return { ok: false, error: "save_failed" };
  }
  await logAudit({ tenantId: tenant.id, actorId: userId, action: d.id ? "category.update" : "category.create", entity: "category", entityId: d.id, diff: { slug: d.slug } });
  return { ok: true };
}

export async function deleteCategoryAction(formData: FormData) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const id = z.string().uuid().parse(formData.get("id"));
  // Products in it become "uncategorized"; sub-categories become top-level (foreign keys: ON DELETE SET NULL).
  const { error } = await supabase.from("categories").delete().eq("id", id).eq("tenant_id", tenant.id);
  if (!error) await logAudit({ tenantId: tenant.id, actorId: userId, action: "category.delete", entity: "category", entityId: id });
  return redirect({ href: "/admin/categories", locale });
}
