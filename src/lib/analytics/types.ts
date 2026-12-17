export type DateRangePreset = "today" | "7d" | "30d" | "month" | "year";

export type EventType =
  | "page_view"
  | "product_view"
  | "product_click"
  | "add_to_cart"
  | "checkout_start"
  | "order_placed"
  | "search"
  | "wishlist_add"
  | "wishlist_remove"
  | "page_duration"
  | "review_submitted";

export type DeviceType = "mobile" | "desktop" | "tablet";

export type GenderSegment = "women" | "men" | "kids" | "unisex";

export interface AnalyticsOverview {
  visitors: number;
  pageviews: number;
  product_views: number;
  cart_adds: number;
  orders_count: number;
  revenue_millimes: number;
  conversion_rate: number;
  cart_abandonment_rate: number;
  average_order_value: number;
  return_rate: number;
  prev_visitors: number;
  prev_orders: number;
  prev_revenue: number;
  delta_revenue_pct: number;
  delta_visitors_pct: number;
}

export interface DeviceStat {
  device: string;
  count: number;
  percentage: number;
}

export interface SourceStat {
  source: string;
  count: number;
  percentage: number;
}

export interface GenderStat {
  segment: string;
  count: number;
  percentage: number;
}

export interface GovernorateStat {
  governorate: string;
  orders_count: number;
  revenue_millimes: number;
}

export interface TimeSeriesPoint {
  date: string;
  label: string;
  visitors: number;
  pageviews: number;
  orders: number;
  revenue_millimes: number;
}

export interface TrafficBreakdown {
  devices: DeviceStat[];
  sources: SourceStat[];
  gender: GenderStat[];
  governorates: GovernorateStat[];
  time_series: TimeSeriesPoint[];
}

export interface ProductFunnelItem {
  product_id: string;
  name: string;
  slug: string;
  image: string | null;
  views: number;
  cart_adds: number;
  orders: number;
  units_sold: number;
  revenue_millimes: number;
  conversion_rate: number;
}

export interface SmartInsight {
  id: string;
  type: "opportunity" | "warning" | "success" | "tip";
  title: string;
  description: string;
  metric?: string;
  actionLabel?: string;
  actionHref?: string;
}

export interface HourlyActivityPoint {
  hour: number;
  label: string;
  events: number;
  visitors: number;
  orders: number;
}

export interface MostClickedProduct {
  product_id: string;
  name: string;
  slug: string;
  image: string | null;
  clicks: number;
  views: number;
  total_interactions: number;
  cart_adds: number;
}

export interface MostLikedProduct {
  product_id: string;
  name: string;
  slug: string;
  image: string | null;
  likes: number;
  avg_rating: number;
  reviews_count: number;
}

export interface PageDurationStat {
  path: string;
  views: number;
  avg_duration_sec: number;
}

export interface JourneyFlow {
  visitors: number;
  product_clicks: number;
  product_views: number;
  wishlists: number;
  cart_adds: number;
  checkout_starts: number;
  orders: number;
}

export interface EngagementAnalytics {
  avg_time_on_site_sec: number;
  avg_pages_per_session: number;
  total_wishlists: number;
  period_wishlists: number;
  total_reviews: number;
  avg_store_rating: number;
  verified_reviews_pct: number;
  hourly_activity: HourlyActivityPoint[];
  most_clicked_products: MostClickedProduct[];
  most_liked_products: MostLikedProduct[];
  top_pages: PageDurationStat[];
  journey_flow: JourneyFlow;
}

export interface AnalyticsData {
  overview: AnalyticsOverview;
  traffic: TrafficBreakdown;
  products: ProductFunnelItem[];
  insights: SmartInsight[];
  engagement: EngagementAnalytics;
}
