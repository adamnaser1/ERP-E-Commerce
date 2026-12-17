import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { OnboardingChecklist } from "@/components/admin/OnboardingChecklist";
import { fetchAnalyticsData } from "@/lib/analytics/server";
import { DashboardClient } from "./DashboardClient";

function extractName(nameObj: unknown): string {
  if (!nameObj) return "Article";
  if (typeof nameObj === "string") return nameObj;
  if (typeof nameObj === "object" && nameObj !== null) {
    const o = nameObj as Record<string, string>;
    return o.fr || o.ar || o.en || Object.values(o)[0] || "Article";
  }
  return "Article";
}

export default async function DashboardPage() {
  const { supabase, tenant, role, locale } = await requireAdmin();
  if (role === "cashier") {
    return redirect({ href: "/admin/pos", locale });
  }

  const in30Days = new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10);

  // Parallel fetch: Analytics, Counts, Recent Orders, Low Stock, Expiring Products
  const [
    analytics,
    { count: productsCount },
    { count: pendingCount },
    { data: ordersData },
    { data: stockData },
    { data: expiringData },
  ] = await Promise.all([
    fetchAnalyticsData(tenant.id, "7d").catch(() => null),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id),
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "pending"),
    supabase
      .from("orders")
      .select("id, order_number, total_millimes, status, created_at, customer:customers(name, phone), shipping_address")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("product_variants")
      .select("id, sku, options, stock, product_id, product:products(name)")
      .eq("tenant_id", tenant.id)
      .lte("stock", 3)
      .order("stock", { ascending: true })
      .limit(5),
    supabase
      .from("products")
      .select("id, name, expires_at")
      .eq("tenant_id", tenant.id)
      .neq("status", "archived")
      .not("expires_at", "is", null)
      .lte("expires_at", in30Days)
      .order("expires_at", { ascending: true })
      .limit(5),
  ]);

  const recentOrders = (ordersData ?? []).map((o: any) => {
    const cust = o.customer as { name?: string } | null;
    const addr = o.shipping_address as { city?: string } | null;
    return {
      id: o.id as string,
      orderNumber: Number(o.order_number) || 0,
      totalMillimes: Number(o.total_millimes) || 0,
      status: (o.status as string) || "pending",
      createdAt: (o.created_at as string) || new Date().toISOString(),
      customerName: cust?.name || "Client anonyme",
      city: addr?.city || "Tunisie",
    };
  });

  const lowStockVariants = (stockData ?? []).map((v: any) => {
    const prod = v.product as { name?: unknown } | null;
    const opts = v.options as { label?: string } | null;
    return {
      id: v.id as string,
      sku: (v.sku as string) || "SKU",
      label: opts?.label || "Standard",
      stock: Number(v.stock) || 0,
      productId: v.product_id as string,
      productName: extractName(prod?.name),
    };
  });

  const expiringProducts = (expiringData ?? []).map((p: { id: string; name: unknown; expires_at: string }) => {
    const daysLeft = Math.ceil((new Date(p.expires_at).getTime() - Date.now()) / 86400000);
    return {
      id: p.id,
      name: extractName(p.name),
      expiresAt: p.expires_at,
      daysLeft,
    };
  });

  const fallbackOverview = {
    visitors: 0,
    pageviews: 0,
    product_views: 0,
    cart_adds: 0,
    orders_count: 0,
    revenue_millimes: 0,
    conversion_rate: 0,
    cart_abandonment_rate: 0,
    average_order_value: 0,
    return_rate: 0,
    prev_visitors: 0,
    prev_orders: 0,
    prev_revenue: 0,
    delta_revenue_pct: 0,
    delta_visitors_pct: 0,
  };

  return (
    <div className="flex flex-col gap-6">
      <OnboardingChecklist tenantId={tenant.id} />
      <DashboardClient
        tenant={{ id: tenant.id, name: tenant.name, currency: tenant.currency }}
        overview={analytics?.overview ?? fallbackOverview}
        topProducts={analytics?.products ?? []}
        timeSeries={analytics?.traffic?.time_series ?? []}
        recentOrders={recentOrders}
        lowStockVariants={lowStockVariants}
        expiringProducts={expiringProducts}
        totalProductsCount={productsCount ?? 0}
        pendingOrdersCount={pendingCount ?? 0}
      />
    </div>
  );
}
