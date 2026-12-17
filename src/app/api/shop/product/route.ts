import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { getProduct } from "@/lib/shop/data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const tenant = await getTenant();
    if (!tenant) return NextResponse.json({ product: null }, { status: 404 });

    const slug = req.nextUrl.searchParams.get("slug")?.trim() ?? "";
    const locale = req.nextUrl.searchParams.get("locale") ?? tenant.default_locale;

    if (!slug || !z.string().min(1).max(200).safeParse(slug).success) {
      return NextResponse.json({ product: null }, { status: 400 });
    }

    const product = await getProduct(tenant.id, slug, locale, tenant.default_locale);
    if (!product) return NextResponse.json({ product: null }, { status: 404 });

    return NextResponse.json({ product, currency: tenant.currency, locale });
  } catch (err) {
    console.warn("[product-api] error:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ product: null }, { status: 500 });
  }
}
