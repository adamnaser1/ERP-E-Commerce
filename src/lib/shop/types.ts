// Shapes shared by server and client storefront code.
export type QuoteLine = {
  variant_id: string; qty: number; name: string | null; image: string | null;
  unit: number | null; line_total: number | null; issue: "unavailable" | "out_of_stock" | null; stock: number | null;
};
export type Quote = {
  lines: QuoteLine[]; subtotal: number; discount: number;
  member_discount?: number; member_discount_percent?: number;
  shipping: number; tva: number; total: number;
  currency: string; shipping_fee: number; free_shipping_over: number | null;
  estimated_delivery?: string;
  zone_name?: string | null;
  governorate?: string;
  promo: { code: string; valid: boolean } | null; can_order: boolean;
  promo_discount?: number;
  loyalty_discount?: number;
  loyalty_points_used?: number;
  loyalty_points_earned?: number;
};
export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: "validation" | "unknown_shop" | "failed" };

export type ProductCardData = {
  id: string; slug: string; name: string; image: string | null; image2: string | null;
  images?: string[];
  minPrice: number; compareAt: number | null; inStock: boolean;
  unitLabel?: string | null;
};
