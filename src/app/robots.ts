import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { normalizeHost } from "@/lib/tenant";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = normalizeHost((await headers()).get("host"));
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/*/admin", "/*/cart", "/*/checkout", "/*/order/"] }],
    sitemap: host ? `https://${host}/sitemap.xml` : undefined,
  };
}
