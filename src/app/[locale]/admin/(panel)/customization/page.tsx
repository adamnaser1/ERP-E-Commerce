import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { pickLocalized } from "@/lib/content";
import { CustomizationForm } from "./CustomizationForm";

export default async function CustomizationPage() {
  const { tenant, locale } = await requireAdmin(["owner", "admin"]);
  const adminClient = createAdminClient();

  const [themeRes, catRes] = await Promise.all([
    adminClient
      .from("tenant_themes")
      .select("logo_url, favicon_url, tokens")
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    adminClient
      .from("categories")
      .select("id, slug, name, image_url")
      .eq("tenant_id", tenant.id)
      .order("position"),
  ]);

  const initialTheme = {
    logoUrl: themeRes.data?.logo_url ?? null,
    faviconUrl: themeRes.data?.favicon_url ?? null,
    tokens: (themeRes.data?.tokens as any) ?? {},
  };

  const categories = (catRes.data ?? []).map((c: any) => ({
    id: c.id,
    slug: c.slug,
    name: pickLocalized(c.name, locale, tenant.default_locale),
    imageUrl: c.image_url ?? null,
  }));

  return (
    <CustomizationForm
      tenantId={tenant.id}
      tenantName={tenant.name}
      initial={initialTheme}
      categories={categories}
    />
  );
}

