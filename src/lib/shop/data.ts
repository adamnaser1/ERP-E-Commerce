import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pickLocalized } from "@/lib/content";
import type { ProductCardData } from "./types";

export type Category = { id: string; slug: string; name: string; parent_id: string | null; image_url?: string | null };

/** Active categories (RLS lets visitors read only active ones). */
export const getCategories = cache(async (tenantId: string, locale: string, defaultLocale: string): Promise<Category[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, slug, name, parent_id, position, image_url")
    .eq("tenant_id", tenantId).eq("is_active", true).order("position").limit(200);
  return (data ?? []).map((c: { id: string; slug: string; name: unknown; parent_id: string | null; image_url?: string | null }) => ({
    id: c.id, slug: c.slug, parent_id: c.parent_id, name: pickLocalized(c.name, locale, defaultLocale),
    image_url: c.image_url ?? null,
  }));
});

type Row = { id: string; slug: string; name: unknown; images: string[]; min_price: number; compare_at: number | null; in_stock: boolean; unit_label?: string | null; total_count: number };

export async function listProducts(opts: {
  tenantId: string; locale: string; defaultLocale: string;
  category?: string; q?: string; sort?: string; limit?: number; offset?: number;
  minPriceMillimes?: number; maxPriceMillimes?: number; inStock?: boolean;
}): Promise<{ items: ProductCardData[]; total: number }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("storefront_products", {
    p_tenant: opts.tenantId, p_category: opts.category || null, p_q: opts.q || null,
    p_sort: opts.sort || null, p_limit: opts.limit ?? 12, p_offset: opts.offset ?? 0,
  });
  let rows = (data ?? []) as Row[];
  // Client-side price/stock filtering (applied before pagination total is computed)
  if (opts.minPriceMillimes != null) rows = rows.filter((r) => r.min_price >= opts.minPriceMillimes!);
  if (opts.maxPriceMillimes != null) rows = rows.filter((r) => r.min_price <= opts.maxPriceMillimes!);
  if (opts.inStock) rows = rows.filter((r) => r.in_stock);
  return {
    total: rows[0]?.total_count ?? 0,
    items: rows.map((r) => ({
      id: r.id, slug: r.slug, name: pickLocalized(r.name, opts.locale, opts.defaultLocale),
      image: r.images?.[0] ?? null, image2: r.images?.[1] ?? null,
      images: r.images ?? [],
      minPrice: r.min_price,
      compareAt: r.compare_at && r.compare_at > r.min_price ? r.compare_at : null, inStock: r.in_stock,
      unitLabel: r.unit_label ?? null,
    })),
  };
}

export type ProductDetail = {
  id: string; slug: string; name: string; description: string; images: string[]; categoryId: string | null;
  specs: { key: string; value: string }[];
  unitLabel: string | null;
  weightGrams: number | null;
  seoTitle?: string;
  seoDescription?: string;
  ogImage?: string | null;
  variants: {
    id: string;
    label: string;
    color?: string | null;
    imageIndex?: number | null;
    price: number;
    compareAt: number | null;
    stock: number | null;
  }[];
};

export const getProduct = cache(async (tenantId: string, slug: string, locale: string, defaultLocale: string): Promise<ProductDetail | null> => {
  const supabase = await createClient();
  const { data: p } = await supabase.from("products")
    .select("id, slug, name, description, specs, unit_label, weight_grams, seo_title, seo_description, og_image, images, category_id, product_variants(id, options, price_millimes, compare_at_millimes, stock, track_stock)")
    .eq("tenant_id", tenantId).eq("slug", slug).eq("status", "active").maybeSingle();
  if (!p) return null;
  type V = { id: string; options: { label?: string; color?: string; image_index?: number } | null; price_millimes: number; compare_at_millimes: number | null; stock: number; track_stock: boolean };
  const variants = ((p.product_variants ?? []) as V[])
    .map((v) => {
      let imgIdx: number | null = v.options?.image_index != null ? Number(v.options.image_index) : null;
      if (imgIdx === null && p.images && p.images.length > 1) {
        const lbl = (v.options?.label ?? "").toLowerCase();
        if (lbl.includes("blanc") || lbl.includes("white")) {
          // Find white image if exists, or check latter images
          const found = p.images.findIndex((img: string) => img.toLowerCase().includes("white") || img.toLowerCase().includes("blanc"));
          imgIdx = found !== -1 ? found : Math.min(5, p.images.length - 1);
        } else if (lbl.includes("noir") || lbl.includes("black")) {
          imgIdx = 0;
        }
      }
      return {
        id: v.id,
        label: v.options?.label ?? "",
        color: v.options?.color ?? null,
        imageIndex: imgIdx,
        price: v.price_millimes,
        compareAt: v.compare_at_millimes && v.compare_at_millimes > v.price_millimes ? v.compare_at_millimes : null,
        stock: v.track_stock ? v.stock : null,
      };
    })
    .sort((a, b) => a.price - b.price || a.label.localeCompare(b.label, locale));
  return {
    id: p.id, slug: p.slug, categoryId: p.category_id, images: p.images ?? [], variants,
    specs: Array.isArray((p as { specs?: unknown }).specs) ? ((p as { specs: { key: string; value: string }[] }).specs) : [],
    unitLabel: ((p as { unit_label?: string | null }).unit_label) ?? null,
    weightGrams: ((p as { weight_grams?: number | null }).weight_grams) ?? null,
    seoTitle: pickLocalized((p as { seo_title?: unknown }).seo_title, locale, defaultLocale) || undefined,
    seoDescription: pickLocalized((p as { seo_description?: unknown }).seo_description, locale, defaultLocale) || undefined,
    ogImage: ((p as { og_image?: string | null }).og_image) ?? null,
    name: pickLocalized(p.name, locale, defaultLocale), description: pickLocalized(p.description, locale, defaultLocale),
  };
});

export type PublicOrder = {
  number: number; status: string; paymentMethod: string; paymentStatus: string; createdAt: string; city: string;
  subtotal: number; discount: number; shipping: number; tva: number; total: number;
  items: { name: string; qty: number; unit: number; total: number }[];
};

/**
 * Order confirmation: the order id is an unguessable UUID (capability link) and must belong to THIS shop.
 * Only non-sensitive fields are returned (no phone, email or street address).
 */
export async function getPublicOrder(tenantId: string, orderId: string): Promise<PublicOrder | null> {
  const admin = createAdminClient();
  const { data: o } = await admin.from("orders")
    .select("order_number, status, payment_method, payment_status, created_at, shipping_address, subtotal_millimes, discount_millimes, shipping_millimes, tva_millimes, total_millimes")
    .eq("id", orderId).eq("tenant_id", tenantId).maybeSingle();
  if (!o) return null;
  const { data: items } = await admin.from("order_items")
    .select("name_snapshot, quantity, unit_price_millimes, line_ht_millimes, line_tva_millimes")
    .eq("order_id", orderId).eq("tenant_id", tenantId);
  return {
    number: o.order_number, status: o.status, paymentMethod: o.payment_method, paymentStatus: o.payment_status,
    createdAt: o.created_at, city: (o.shipping_address as { city?: string })?.city ?? "",
    subtotal: o.subtotal_millimes, discount: o.discount_millimes, shipping: o.shipping_millimes, tva: o.tva_millimes, total: o.total_millimes,
    items: (items ?? []).map((i: { name_snapshot: string; quantity: number; unit_price_millimes: number; line_ht_millimes: number; line_tva_millimes: number }) => ({
      name: i.name_snapshot, qty: i.quantity, unit: i.unit_price_millimes, total: i.line_ht_millimes + i.line_tva_millimes,
    })),
  };
}
