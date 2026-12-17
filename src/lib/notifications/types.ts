export type NotificationEvent =
  | "order_created"
  | "order_confirmed"
  | "order_shipped"
  | "order_delivered"
  | "order_cancelled"
  | "payment_failed"
  | "low_stock";

export type NotificationChannel = "email" | "whatsapp" | "sms";

export type NotificationStatus = "pending" | "sending" | "sent" | "failed" | "skipped";

export interface OrderNotificationPayload {
  orderId: string;
  orderNumber: number;
  totalMillimes: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  locale: "fr" | "ar" | "en";
  itemsCount: number;
  itemsSummary: string;
  trackingUrl?: string;
  cancelReason?: string;
  status?: string;
}

export interface LowStockNotificationPayload {
  variantId: string;
  productName: string;
  sku?: string | null;
  currentStock: number;
  threshold: number;
}

export interface PaymentFailedNotificationPayload {
  orderId: string;
  orderNumber: number;
  amountMillimes: number;
  customerName: string;
  reason?: string;
}

export type NotificationPayload =
  | OrderNotificationPayload
  | LowStockNotificationPayload
  | PaymentFailedNotificationPayload
  | Record<string, unknown>;

