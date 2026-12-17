import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { pickLocalized } from "@/lib/content";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const tenant = await getTenant();
    if (!tenant) return NextResponse.json({ items: [] }, { status: 404 });

    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const locale = req.nextUrl.searchParams.get("locale") ?? tenant.default_locale;
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? "6"), 10);

    if (!q || q.length < 2) return NextResponse.json({ items: [] });

    const supabase = await createClient();
    const { data } = await supabase.rpc("storefront_products", {
      p_tenant: tenant.id,
      p_q: q,
      p_limit: limit,
      p_offset: 0,
      p_category: null,
      p_sort: null,
    });

    const rows = (data ?? []) as {
      id: string;
      slug: string;
      name: unknown;
      images: string[];
      min_price: number;
      compare_at: number | null;
      in_stock: boolean;
      unit_label?: string | null;
      total_count: number;
    }[];

    const items = rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: pickLocalized(r.name, locale, tenant.default_locale),
      image: r.images?.[0] ?? null,
      minPrice: r.min_price,
      inStock: r.in_stock,
    }));

    return NextResponse.json({ items });
  } catch (err) {
    console.warn("[search] error:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ items: [] }, { status: 500 });
  }
}
