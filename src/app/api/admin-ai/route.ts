import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { routeAdminAiQuery } from "@/lib/admin-ai/router";

export type { ActionProposal } from "@/lib/admin-ai/router";

export async function POST(req: NextRequest) {
  try {
    const { tenant } = await requireAdmin(["owner", "admin", "staff"]);
    const { message } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message requis." }, { status: 400 });
    }

    const admin = createAdminClient();

    // 1. Gather authoritative live store context
    const [productsRes, ordersRes, promosRes, zonesRes, pageviewsRes] = await Promise.all([
      admin
        .from("products")
        .select(
          "id, name, slug, status, description, product_variants(id, sku, options, price_millimes, stock)"
        )
        .eq("tenant_id", tenant.id),
      admin
        .from("orders")
        .select(
          "id, order_number, shipping_address, total_millimes, status, payment_status, created_at"
        )
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("promotions")
        .select("id, code, type, value, is_active, used_count, usage_limit")
        .eq("tenant_id", tenant.id),
      admin
        .from("shipping_zones")
        .select("id, name, name_ar, fee_millimes, free_shipping_over_millimes, is_active")
        .eq("tenant_id", tenant.id),
      admin
        .from("page_views")
        .select("id, visitor_id, path, created_at")
        .eq("tenant_id", tenant.id)
        .limit(200),
    ]);

    const products = productsRes.data ?? [];
    const orders = ordersRes.data ?? [];
    const promos = promosRes.data ?? [];
    const zones = zonesRes.data ?? [];
    const pageviews = pageviewsRes.data ?? [];

    // 2. Run entity-aware multi-intent command & query router
    const { reply, actionProposal } = routeAdminAiQuery(message, {
      tenantName: tenant.name,
      defaultLocale: tenant.default_locale,
      products,
      orders,
      promos,
      zones,
      pageviews,
    });

    const confirmedRevenue =
      orders
        .filter((o: any) => ["confirmed", "shipped", "delivered"].includes(o.status))
        .reduce((sum: number, o: any) => sum + (o.total_millimes || 0), 0) / 1000;

    let lowStockCount = 0;
    for (const p of products) {
      for (const v of (p.product_variants as any[]) || []) {
        if (v.stock <= 5) lowStockCount++;
      }
    }

    return NextResponse.json({
      reply,
      actionProposal,
      storeSummary: {
        totalProducts: products.length,
        lowStockCount,
        totalRevenueDt: confirmedRevenue.toFixed(3),
        totalOrders: orders.length,
      },
    });
  } catch (err: any) {
    console.error("Admin AI error:", err);
    return NextResponse.json({ error: "Erreur serveur IA." }, { status: 500 });
  }
}
