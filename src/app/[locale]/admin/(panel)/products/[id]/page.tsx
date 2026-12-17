import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { millimesToInput } from "@/lib/money";
import { getCategoryOptions } from "@/lib/admin/categories";
import { normalizeShopTypes } from "@/lib/shop-types";
import { ProductForm, type InitialProduct } from "../ProductForm";

type VariantRow = {
  id: string; sku: string | null; options: { label?: string; color?: string; image_index?: number } | null;
  price_millimes: number; compare_at_millimes: number | null; stock: number;
};

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const { data: p } = await supabase
    .from("products")
    .select("id, category_id, slug, status, tva_rate, name, description, specs, unit_label, weight_grams, expires_at, seo_title, seo_description, og_image, images, product_variants(id, sku, options, price_millimes, compare_at_millimes, stock)")
    .eq("id", id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!p) notFound();

  const initial: InitialProduct = {
    id: p.id,
    categoryId: p.category_id,
    slug: p.slug,
    status: p.status,
    tvaRate: Number(p.tva_rate),
    name: p.name ?? {},
    description: p.description ?? {},
    specs: Array.isArray(p.specs) ? p.specs : [],
    unitLabel: p.unit_label ?? "",
    weightGrams: p.weight_grams ?? null,
    expiresAt: p.expires_at ?? "",
    seoTitle: p.seo_title ?? {},
    seoDescription: p.seo_description ?? {},
    ogImage: p.og_image ?? "",
    images: p.images ?? [],
    variants: (p.product_variants ?? []).map((v: VariantRow) => ({
      id: v.id,
      label: v.options?.label ?? "",
      color: v.options?.color ?? "",
      imageIndex: v.options?.image_index ?? null,
      sku: v.sku ?? "",
      price: millimesToInput(v.price_millimes),
      compareAt: millimesToInput(v.compare_at_millimes),
      stock: v.stock,
    })),
  };

  const categories = await getCategoryOptions(supabase, tenant.id, locale, tenant.default_locale);
  const shopTypes = normalizeShopTypes((tenant.theme?.tokens as { shopTypes?: unknown } | undefined)?.shopTypes);
  return <ProductForm tenantId={tenant.id} locales={tenant.locales} defaultLocale={tenant.default_locale} initial={initial} categories={categories} shopTypes={shopTypes} />;
}
