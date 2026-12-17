"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { GOVERNORATE_COORDS } from "@/lib/shop/governorates";

const trackingSchema = z.object({
  orderNumber: z.number().int().positive(),
  phone: z.string().transform((s) => s.replace(/[^0-9]/g, "")).pipe(z.string().min(8).max(15)),
  turnstileToken: z.string().optional(),
});

export interface OrderTrackingCheckpoint {
  id: string;
  locationName: string;
  city: string | null;
  governorate: string | null;
  lat: number | null;
  lng: number | null;
  statusNote: string | null;
  courierName: string | null;
  createdAt: string;
}

export interface OrderTrackingResult {
  ok: boolean;
  error?: "validation" | "rate_limited" | "captcha_failed" | "not_found" | "failed";
  data?: {
    orderNumber: number;
    status: string;
    createdAt: string;
    totalMillimes: number;
    paymentMethod: string;
    paymentStatus: string;
    cancelReason?: string | null;
    cancelledAt?: string | null;
    itemsCount: number;
    destination: {
      city: string | null;
      governorate: string | null;
      lat: number | null;
      lng: number | null;
    };
    trackingCode: string | null;
    courierName: string | null;
    currentLocation: string | null;
    currentCity: string | null;
    currentGovernorate: string | null;
    currentLat: number | null;
    currentLng: number | null;
    locationUpdatedAt: string | null;
    locationHistory: OrderTrackingCheckpoint[];
    timeline: Array<{
      key: string;
      label: string;
      date?: string | null;
      completed: boolean;
      current: boolean;
    }>;
  };
}

export async function lookupOrderTrackingAction(input: unknown): Promise<OrderTrackingResult> {
  const hdrs = await headers();
  const ip = await getClientIpFromHeaders(hdrs);

  // 1. Rate limit: 10 queries per minute per IP to prevent enumeration
  const allowed = await checkRateLimit(`tracking:ip:${ip}`, 60, 10);
  if (!allowed) {
    return { ok: false, error: "rate_limited" };
  }

  // 2. Validate input
  const parsed = trackingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }

  // 3. Verify Turnstile
  const turnstileOk = await verifyTurnstile(parsed.data.turnstileToken);
  if (!turnstileOk) {
    return { ok: false, error: "captcha_failed" };
  }

  const tenant = await getTenant();
  if (!tenant) {
    return { ok: false, error: "failed" };
  }

  const admin = createAdminClient();

  // 4. Query order by tenant_id and order_number (include customer phone + tracking columns)
  const { data: order, error } = await admin
    .from("orders")
    .select(`
      id,
      order_number,
      status,
      payment_method,
      payment_status,
      total_millimes,
      shipping_address,
      created_at,
      cancelled_at,
      cancel_reason,
      tracking_code,
      courier_name,
      current_location,
      current_city,
      current_governorate,
      current_lat,
      current_lng,
      location_updated_at,
      customer:customers ( phone ),
      order_items ( id, quantity )
    `)
    .eq("tenant_id", tenant.id)
    .eq("order_number", parsed.data.orderNumber)
    .maybeSingle();

  if (error || !order) {
    return { ok: false, error: "not_found" };
  }

  // 5. Verify phone number matches shipping_address.phone OR customers.phone (last 8 digits)
  const addr = (order.shipping_address ?? {}) as Record<string, string | undefined>;
  const addrPhone = (addr.phone || "").replace(/[^0-9]/g, "");
  const custRaw = Array.isArray(order.customer) ? order.customer[0] : order.customer;
  const custPhone = ((custRaw as { phone?: string } | null)?.phone || "").replace(/[^0-9]/g, "");

  const inputSuffix = parsed.data.phone.slice(-8);
  const matchesAddr = addrPhone.length >= 8 && addrPhone.slice(-8) === inputSuffix;
  const matchesCust = custPhone.length >= 8 && custPhone.slice(-8) === inputSuffix;

  if (!matchesAddr && !matchesCust) {
    return { ok: false, error: "not_found" };
  }

  // 6. Load location checkpoints history
  const { data: events } = await admin
    .from("order_tracking_events")
    .select("id, location_name, city, governorate, lat, lng, status_note, courier_name, created_at")
    .eq("tenant_id", tenant.id)
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(20);

  const locationHistory: OrderTrackingCheckpoint[] = (events ?? []).map((ev) => ({
    id: ev.id,
    locationName: ev.location_name,
    city: ev.city ?? null,
    governorate: ev.governorate ?? null,
    lat: ev.lat ?? null,
    lng: ev.lng ?? null,
    statusNote: ev.status_note ?? null,
    courierName: ev.courier_name ?? null,
    createdAt: ev.created_at,
  }));

  // 7. Build milestone timeline
  const statusOrder = ["pending", "confirmed", "shipped", "delivered"];
  const currentStatus = order.status;
  const isCancelled = currentStatus === "cancelled" || currentStatus === "returned";

  const timeline = [
    {
      key: "pending",
      label: "Commande reçue",
      date: order.created_at,
      completed: true,
      current: currentStatus === "pending",
    },
    {
      key: "confirmed",
      label: "Confirmée & en préparation",
      date: null,
      completed: statusOrder.indexOf(currentStatus) >= 1 && !isCancelled,
      current: currentStatus === "confirmed",
    },
    {
      key: "shipped",
      label: "Expédiée (En livraison)",
      date: order.location_updated_at ?? null,
      completed: statusOrder.indexOf(currentStatus) >= 2 && !isCancelled,
      current: currentStatus === "shipped",
    },
    {
      key: "delivered",
      label: "Livrée",
      date: null,
      completed: currentStatus === "delivered",
      current: currentStatus === "delivered",
    },
  ];

  const items = (order.order_items as Array<{ quantity: number }>) || [];
  const itemsCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const destGov = addr.governorate || null;
  const destCoords = destGov ? GOVERNORATE_COORDS[destGov] : undefined;

  return {
    ok: true,
    data: {
      orderNumber: order.order_number,
      status: order.status,
      createdAt: order.created_at,
      totalMillimes: order.total_millimes,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      cancelReason: isCancelled ? order.cancel_reason : null,
      cancelledAt: isCancelled ? order.cancelled_at : null,
      itemsCount,
      destination: {
        city: addr.city || null,
        governorate: destGov,
        lat: destCoords?.lat ?? null,
        lng: destCoords?.lng ?? null,
      },
      trackingCode: order.tracking_code ?? null,
      courierName: order.courier_name ?? null,
      currentLocation: order.current_location ?? null,
      currentCity: order.current_city ?? null,
      currentGovernorate: order.current_governorate ?? null,
      currentLat: order.current_lat ?? null,
      currentLng: order.current_lng ?? null,
      locationUpdatedAt: order.location_updated_at ?? null,
      locationHistory,
      timeline,
    },
  };
}
