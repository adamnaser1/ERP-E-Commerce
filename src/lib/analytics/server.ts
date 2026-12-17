import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { withTransientRetry } from "@/lib/supabase/retry";
import type {
  AnalyticsData,
  AnalyticsOverview,
  TrafficBreakdown,
  ProductFunnelItem,
  SmartInsight,
  EngagementAnalytics,
} from "./types";

export type DateRangePreset = "today" | "7d" | "30d" | "month" | "year";

export function getDateRangeBounds(preset: DateRangePreset): { start: Date; end: Date } {
  const end = new Date();
  const start = new Date();

  switch (preset) {
    case "today":
      start.setHours(0, 0, 0, 0);
      break;
    case "7d":
      start.setDate(end.getDate() - 7);
      break;
    case "30d":
      start.setDate(end.getDate() - 30);
      break;
    case "month":
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      break;
    case "year":
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
      break;
    default:
      start.setDate(end.getDate() - 30);
  }

  return { start, end };
}

export async function fetchAnalyticsData(
  tenantId: string,
  preset: DateRangePreset = "30d"
): Promise<AnalyticsData> {
  const { start, end } = getDateRangeBounds(preset);
  const supabase = createAdminClient();

  const [overviewRes, trafficRes, productsRes, engagementRes] = await Promise.all([
    withTransientRetry(() =>
      supabase.rpc("get_analytics_overview", {
        p_tenant: tenantId,
        p_start: start.toISOString(),
        p_end: end.toISOString(),
      }),
    ),
    withTransientRetry(() =>
      supabase.rpc("get_analytics_traffic", {
        p_tenant: tenantId,
        p_start: start.toISOString(),
        p_end: end.toISOString(),
      }),
    ),
    withTransientRetry(() =>
      supabase.rpc("get_analytics_products", {
        p_tenant: tenantId,
        p_start: start.toISOString(),
        p_end: end.toISOString(),
        p_limit: 12,
      }),
    ),
    withTransientRetry(() =>
      supabase.rpc("get_engagement_analytics", {
        p_tenant: tenantId,
        p_start: start.toISOString(),
        p_end: end.toISOString(),
      }),
    ),
  ]);

  if (overviewRes.error) {
    console.warn("Error fetching analytics overview:", overviewRes.error.message ?? String(overviewRes.error));
  }
  if (trafficRes.error) {
    console.warn("Error fetching analytics traffic:", trafficRes.error.message ?? String(trafficRes.error));
  }
  if (productsRes.error) {
    console.warn("Error fetching analytics products:", productsRes.error.message ?? String(productsRes.error));
  }
  if (engagementRes.error) {
    console.warn("Error fetching engagement analytics:", engagementRes.error.message ?? String(engagementRes.error));
  }

  const overview: AnalyticsOverview = (overviewRes.data as AnalyticsOverview) || {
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

  const traffic: TrafficBreakdown = (trafficRes.data as TrafficBreakdown) || {
    devices: [],
    sources: [],
    gender: [],
    governorates: [],
    time_series: [],
  };

  const products: ProductFunnelItem[] = (productsRes.data as ProductFunnelItem[]) || [];

  const engagement: EngagementAnalytics = (engagementRes.data as EngagementAnalytics) || {
    avg_time_on_site_sec: 0,
    avg_pages_per_session: 0,
    total_wishlists: 0,
    period_wishlists: 0,
    total_reviews: 0,
    avg_store_rating: 0,
    verified_reviews_pct: 0,
    hourly_activity: [],
    most_clicked_products: [],
    most_liked_products: [],
    top_pages: [],
    journey_flow: {
      visitors: 0,
      product_clicks: 0,
      product_views: 0,
      wishlists: 0,
      cart_adds: 0,
      checkout_starts: 0,
      orders: 0,
    },
  };

  const insights = generateInsights(overview, traffic, products);

  return {
    overview,
    traffic,
    products,
    insights,
    engagement,
  };
}

function generateInsights(
  overview: AnalyticsOverview,
  traffic: TrafficBreakdown,
  products: ProductFunnelItem[]
): SmartInsight[] {
  const insights: SmartInsight[] = [];

  // 1. Mobile Dominance Insight
  const mobileStat = traffic.devices.find((d) => d.device.toLowerCase() === "mobile");
  if (mobileStat && mobileStat.percentage > 60) {
    insights.push({
      id: "mobile-optimization",
      type: "tip",
      title: "Trafic ultra-majoritaire sur Smartphone",
      description: `${mobileStat.percentage}% de vos visiteurs naviguent depuis un mobile. Veillez à ce que vos photos de produits soient légères et le tunnel de commande rapide en un clic.`,
      metric: `${mobileStat.percentage}% Mobile`,
    });
  }

  // 2. High Interest / Low Conversion Product (Funnel bottleneck)
  const highViewLowConv = products.find(
    (p) => p.views >= 10 && p.conversion_rate < 3.0 && p.cart_adds > 0
  );
  if (highViewLowConv) {
    insights.push({
      id: "product-conversion-opportunity",
      type: "opportunity",
      title: `Opportunité de conversion : ${highViewLowConv.name}`,
      description: `Ce produit cumule ${highViewLowConv.views} vues et ${highViewLowConv.cart_adds} ajouts au panier, mais son taux de finalisation est de seulement ${highViewLowConv.conversion_rate}%. Une remise de 5% ou de meilleures photos pourraient déclencher l'achat.`,
      metric: `${highViewLowConv.conversion_rate}% Conv.`,
      actionLabel: "Modifier le produit",
      actionHref: `/admin/products/${highViewLowConv.product_id}`,
    });
  }

  // 3. Best Performing Acquisition Channel
  const topSource = traffic.sources[0];
  if (topSource && topSource.count > 0) {
    insights.push({
      id: "top-traffic-source",
      type: "success",
      title: `Canal d'acquisition n°1 : ${topSource.source}`,
      description: `${topSource.source} génère ${topSource.percentage}% de votre trafic total. Renforcez vos publications et vos stories sur ce canal pour maximiser vos commandes.`,
      metric: `${topSource.percentage}% du trafic`,
    });
  }

  // 4. Cart Abandonment Rate Alert
  if (overview.cart_abandonment_rate > 50) {
    insights.push({
      id: "cart-abandonment",
      type: "warning",
      title: "Optimisation de l'abandon de panier",
      description: `Votre taux d'abandon panier est de ${overview.cart_abandonment_rate}%. Assurez-vous que les frais de livraison sont clairement affichés dès la fiche produit pour éviter les surprises au paiement.`,
      metric: `${overview.cart_abandonment_rate}% d'abandon`,
      actionLabel: "Gérer la livraison",
      actionHref: "/admin/settings",
    });
  }

  // 5. Regional Demand Leader
  const topGov = traffic.governorates[0];
  if (topGov && topGov.orders_count > 0) {
    insights.push({
      id: "regional-demand",
      type: "tip",
      title: `Région la plus active : ${topGov.governorate}`,
      description: `${topGov.governorate} représente le plus gros volume de vos commandes (${topGov.orders_count} commandes). Envisagez un partenariat avec un livreur express dédié pour cette région.`,
      metric: `${topGov.orders_count} commandes`,
    });
  }

  return insights;
}

