import { requireAdmin } from "@/lib/admin/session";
import { getCategoryOptions } from "@/lib/admin/categories";
import { normalizeShopTypes } from "@/lib/shop-types";
import { ProductForm } from "../ProductForm";

export default async function NewProductPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const categories = await getCategoryOptions(supabase, tenant.id, locale, tenant.default_locale);
  const shopTypes = normalizeShopTypes((tenant.theme?.tokens as { shopTypes?: unknown } | undefined)?.shopTypes);
  return <ProductForm tenantId={tenant.id} locales={tenant.locales} defaultLocale={tenant.default_locale} categories={categories} shopTypes={shopTypes} />;
}
