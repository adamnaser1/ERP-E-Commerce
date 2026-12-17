"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { productInputSchema } from "@/lib/validation/product";

export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; error: string; details?: string };

export async function saveProductAction(input: unknown): Promise<SaveResult> {
  // Never trust the browser: re-check login + MFA + membership + role on EVERY action call.
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);

  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const fieldPath = firstIssue.path.join(".");
    console.warn("Product validation failed:", firstIssue.path, firstIssue.message);
    return {
      ok: false,
      error: "validation",
      details: `${fieldPath}: ${firstIssue.message}`,
    };
  }
  const d = parsed.data;

  // Images must be files this tenant uploaded to its own storage folder.
  const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${tenant.id}/`;
  if (!d.images.every((u) => u.startsWith(prefix))) return { ok: false, error: "invalid_image" };

  // Keep only the languages this shop actually enabled; default language name is required.
  const pickLocales = (r: Record<string, string>) =>
    Object.fromEntries(Object.entries(r).filter(([k, v]) => tenant.locales.includes(k) && v));
  const name = pickLocales(d.name);
  if (!name[tenant.default_locale]) return { ok: false, error: "missing_name" };

  const payload = {
    id: d.id ?? null,
    slug: d.slug,
    category_id: d.categoryId,
    status: d.status,
    tva_rate: d.tvaRate,
    name,
    description: pickLocales(d.description),
    specs: d.specs ?? [],
    unit_label: d.unitLabel || null,
    weight_grams: d.weightGrams ?? null,
    expires_at: d.expiresAt || null,
    seo_title: pickLocales(d.seoTitle ?? {}),
    seo_description: pickLocales(d.seoDescription ?? {}),
    og_image: d.ogImage || null,
    images: d.images,
    variants: d.variants.map((v, idx) => ({
      id: v.id ?? null,
      label: v.label || (v.color ? `Variante ${idx + 1}` : "Standard"),
      color: v.color || null,
      image_index: v.imageIndex != null ? v.imageIndex : null,
      sku: v.sku,
      price_millimes: v.price,
      compare_at_millimes: v.compareAt,
      stock: v.stock,
    })),
  };

  // One atomic database transaction, executed with the USER's permissions (RLS + MFA apply).
  const { data, error } = await supabase.rpc("save_product", { p_tenant: tenant.id, p: payload });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "slug_taken" };
    console.error("save_product failed", error.code, error.message);
    return { ok: false, error: "save_failed", details: error.message };
  }

  await logAudit({
    tenantId: tenant.id, actorId: userId,
    action: d.id ? "product.update" : "product.create", entity: "product", entityId: data as string,
    diff: { slug: d.slug, status: d.status, variants: d.variants.length },
  });
  return { ok: true, id: data as string };
}

export async function deleteProductAction(id: string) {
  const { supabase, tenant, userId, locale } = await requireAdmin(["owner", "admin"]);
  const productId = z.string().uuid().parse(id);

  const { error } = await supabase.from("products").delete().eq("id", productId).eq("tenant_id", tenant.id);
  if (error) {
    console.error("delete product failed", error.message);
    return;
  }
  await logAudit({ tenantId: tenant.id, actorId: userId, action: "product.delete", entity: "product", entityId: productId });
  return redirect({ href: "/admin/products", locale });
}

export async function deleteProductFromListAction(id: string) {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const productId = z.string().uuid().parse(id);

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("tenant_id", tenant.id);

  if (error) {
    // If referenced by historical orders/movements, archive safely instead
    if (error.code === "23503") {
      await supabase
        .from("products")
        .update({ status: "archived" })
        .eq("id", productId)
        .eq("tenant_id", tenant.id);
      await logAudit({
        tenantId: tenant.id,
        actorId: userId,
        action: "product.archive",
        entity: "product",
        entityId: productId,
      });
      revalidatePath("/[locale]/admin/products", "page");
      return { ok: true, archived: true };
    }
    return { ok: false, error: error.message };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "product.delete",
    entity: "product",
    entityId: productId,
  });
  revalidatePath("/[locale]/admin/products", "page");
  return { ok: true, archived: false };
}

export async function bulkProductsAction(
  ids: string[],
  op: "delete" | "activate" | "draft" | "archive"
) {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const validIds = z.array(z.string().uuid()).min(1).max(200).parse(ids);

  if (op === "activate" || op === "draft" || op === "archive") {
    const status = op === "activate" ? "active" : op;
    const { error } = await supabase
      .from("products")
      .update({ status })
      .in("id", validIds)
      .eq("tenant_id", tenant.id);

    if (error) return { ok: false, error: error.message };

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: `product.bulk_${op}`,
      entity: "product",
      diff: { count: validIds.length, status },
    });

    revalidatePath("/[locale]/admin/products", "page");
    return { ok: true, count: validIds.length, archivedCount: 0 };
  }

  // Bulk delete with safe FK archive fallback per item
  let deletedCount = 0;
  let archivedCount = 0;

  for (const pid of validIds) {
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", pid)
      .eq("tenant_id", tenant.id);

    if (error) {
      if (error.code === "23503") {
        await supabase
          .from("products")
          .update({ status: "archived" })
          .eq("id", pid)
          .eq("tenant_id", tenant.id);
        archivedCount++;
      }
    } else {
      deletedCount++;
    }
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "product.bulk_delete",
    entity: "product",
    diff: { deletedCount, archivedCount },
  });

  revalidatePath("/[locale]/admin/products", "page");
  return { ok: true, count: deletedCount, archivedCount };
}
