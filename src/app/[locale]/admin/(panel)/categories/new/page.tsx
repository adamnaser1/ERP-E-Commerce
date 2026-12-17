import { requireAdmin } from "@/lib/admin/session";
import { getCategoryOptions } from "@/lib/admin/categories";
import { CategoryForm } from "../CategoryForm";

export default async function NewCategoryPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const parents = (await getCategoryOptions(supabase, tenant.id, locale, tenant.default_locale));
  // only top-level categories can be parents
  const { data } = await supabase.from("categories").select("id").eq("tenant_id", tenant.id).is("parent_id", null);
  const topIds = new Set((data ?? []).map((r: { id: string }) => r.id));
  return (
    <CategoryForm
      locales={tenant.locales}
      defaultLocale={tenant.default_locale}
      parents={parents.filter((p) => topIds.has(p.id))}
      tenantId={tenant.id}
    />
  );
}
