import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { routing } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";
import { getTenant, normalizeHost } from "@/lib/tenant";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tenant = await getTenant();
  const host = normalizeHost((await headers()).get("host"));
  if (!tenant || !host) return [];
  const base = `https://${host}`;
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("slug, updated_at")
    .eq("tenant_id", tenant.id).eq("status", "active").order("updated_at", { ascending: false }).limit(5000);

  const locales = routing.locales.filter((l) => tenant.locales.includes(l));
  const pages = locales.flatMap((l) => [
    { url: `${base}/${l}`, changeFrequency: "weekly" as const, priority: 1 },
    { url: `${base}/${l}/products`, changeFrequency: "daily" as const, priority: 0.8 },
  ]);
  const products = (data ?? []).flatMap((p: { slug: string; updated_at: string }) =>
    locales.map((l) => ({ url: `${base}/${l}/products/${p.slug}`, lastModified: p.updated_at, changeFrequency: "weekly" as const, priority: 0.6 })));
  return [...pages, ...products];
}
