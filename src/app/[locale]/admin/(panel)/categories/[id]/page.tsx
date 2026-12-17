import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { getCategoryOptions } from "@/lib/admin/categories";
import { CategoryForm } from "../CategoryForm";

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);

  const { data: c } = await supabase
    .from("categories")
    .select("id, slug, name, parent_id, position, is_active, image_url")
    .eq("id", id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!c) notFound();

  const { data: tops } = await supabase.from("categories").select("id").eq("tenant_id", tenant.id).is("parent_id", null);
  const topIds = new Set((tops ?? []).map((r: { id: string }) => r.id));
  const parents = (await getCategoryOptions(supabase, tenant.id, locale, tenant.default_locale)).filter((p) => topIds.has(p.id));

  return (
    <CategoryForm
      locales={tenant.locales}
      defaultLocale={tenant.default_locale}
      parents={parents}
      tenantId={tenant.id}
      initial={{
        id: c.id,
        slug: c.slug,
        parentId: c.parent_id,
        position: c.position,
        isActive: c.is_active,
        name: c.name ?? {},
        imageUrl: c.image_url ?? null,
      }}
    />
  );
}
