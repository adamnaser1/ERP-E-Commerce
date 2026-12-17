import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant";
import { getProviderAdapter } from "@/lib/payments/registry";
import { getCurrentCustomer } from "@/lib/shop/customer";

const phone = z.string().transform((s) => s.replace(/[\s.-]/g, "")).pipe(z.string().regex(/^(\+216|00216)?[0-9]{8}$/));

export const checkoutSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    phone,
    email: z.string().email().max(254).optional().or(z.literal("")),
  }),
  address: z.object({
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(100),
    governorate: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  items: z.array(z.object({ variantId: z.string().uuid(), qty: z.number().int().min(1).max(100) })).min(1).max(50),
  promoCode: z.string().trim().max(30).optional(),
  loyaltyPoints: z.number().int().min(0).max(1000000).optional(),
  paymentMethod: z.enum(["cod", "konnect", "flouci", "paymee"]),
});

export type PlaceOrderResult =
  | { ok: true; orderId: string; orderNumber: number; totalMillimes: number; payUrl?: string }
  | {
      ok: false;
      error:
        | "validation"
        | "unknown_shop"
        | "out_of_stock"
        | "unavailable"
        | "invalid_promo"
        | "invalid_payment_creds"
        | "payment_failed"
        | "failed";
    };

const KNOWN = new Set(["out_of_stock", "unavailable", "invalid_promo"]);

/**
 * The shop (tenant) comes from the request's Host header, NEVER from the request body.
 * Prices, stock, promo, VAT and shipping are all recomputed inside the database (place_order).
 */
export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  const tenant = await getTenant();
  if (!tenant) return { ok: false, error: "unknown_shop" };
  return placeOrderFor(tenant.id, input);
}

/** For trusted server code only (e.g. admin phone orders): tenantId must come from the verified session. */
export async function placeOrderFor(tenantId: string, input: unknown): Promise<PlaceOrderResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    console.error("placeOrder validation failed:", parsed.error.format());
    return { ok: false, error: "validation" };
  }
  const d = parsed.data;

  const customer = await getCurrentCustomer();
  const isMember = !!customer;

  const { data, error } = await createAdminClient().rpc("place_order", {
    p_tenant: tenantId,
    p: {
      payment_method: d.paymentMethod,
      promo_code: d.promoCode || null,
      loyalty_points: customer ? (d.loyaltyPoints ?? 0) : 0,
      is_member: isMember,
      customer: {
        name: d.customer.name,
        phone: d.customer.phone,
        email: d.customer.email || null,
        user_id: customer?.id || null,
      },
      shipping_address: d.address,
      items: d.items.map((i) => ({ variant_id: i.variantId, qty: i.qty })),
    },
  });

  if (error) {
    if (KNOWN.has(error.message)) return { ok: false, error: error.message as "out_of_stock" | "unavailable" | "invalid_promo" };
    if (["invalid_customer", "invalid_address", "invalid_items", "invalid_qty"].includes(error.message)) return { ok: false, error: "validation" };
    console.error("place_order failed", error.message);
    return { ok: false, error: "failed" };
  }
  const r = data as { order_id: string; order_number: number; total_millimes: number };

  // Mark any matching abandoned checkout cart as recovered
  try {
    const cleanPhone = d.customer.phone.replace(/[\s.-]/g, "");
    await createAdminClient()
      .from("abandoned_carts")
      .update({
        status: "recovered",
        recovered_order_id: r.order_id,
        updated_at: new Date().toISOString(),
      })
      .eq("tenant_id", tenantId)
      .eq("customer_phone", cleanPhone)
      .neq("status", "recovered");
  } catch {
    // non-fatal
  }

  // For online payment methods, initialise with provider
  if (d.paymentMethod !== "cod") {
    try {
      const adapter = await getProviderAdapter(tenantId, d.paymentMethod);
      if (!adapter) {
        console.error(`Payment adapter not configured for ${d.paymentMethod}`);
        return { ok: false, error: "invalid_payment_creds" };
      }

      const hdrs = await headers();
      const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "localhost:3000";
      const proto = hdrs.get("x-forwarded-proto") ?? "http";
      const baseUrl = `${proto}://${host}`;
      const webhookUrl = `${baseUrl}/api/payments/webhook/${d.paymentMethod}?tenant=${tenantId}`;
      const successUrl = `${baseUrl}/fr/payment-status?orderId=${r.order_id}&provider=${d.paymentMethod}`;
      const failUrl = `${baseUrl}/fr/payment-status?orderId=${r.order_id}&provider=${d.paymentMethod}&status=failed`;

      const init = await adapter.init({
        orderId: r.order_id,
        orderNumber: r.order_number,
        totalMillimes: r.total_millimes,
        currency: "TND",
        customer: { name: d.customer.name, phone: d.customer.phone, email: d.customer.email },
        webhookUrl,
        successUrl,
        failUrl,
      });

      // Insert payment row
      await createAdminClient().from("payments").insert({
        tenant_id: tenantId,
        order_id: r.order_id,
        provider: d.paymentMethod,
        provider_ref: init.providerRef,
        amount_millimes: r.total_millimes,
        status: "pending",
        raw_payload: { initiated_at: new Date().toISOString() },
      });

      // Enqueue notification for order creation
      try {
        const { triggerOrderLifecycleNotifications, triggerLowStockCheck } = await import("@/lib/notifications/outbox");
        await Promise.all([
          triggerOrderLifecycleNotifications({ tenantId, orderId: r.order_id, event: "order_created" }),
          triggerLowStockCheck(tenantId, d.items.map((i) => i.variantId)),
        ]);
      } catch (e) {
        console.error("Failed to enqueue notifications:", e);
      }

      return {
        ok: true,
        orderId: r.order_id,
        orderNumber: r.order_number,
        totalMillimes: r.total_millimes,
        payUrl: init.payUrl,
      };
    } catch (err) {
      console.error("Payment init failed:", err);
      // Clean up the order in DB so no dangling pending order or locked stock remains
      try {
        await createAdminClient().rpc("expire_unpaid_order", {
          p_tenant: tenantId,
          p_order: r.order_id,
        });
      } catch (cleanErr) {
        console.error("Order cleanup failed:", cleanErr);
      }

      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.includes("401") ||
        errMsg.includes("AUTHENTICATE_TOKEN_INVALID") ||
        errMsg.includes("Invalid Api Key")
      ) {
        return { ok: false, error: "invalid_payment_creds" };
      }
      return { ok: false, error: "payment_failed" };
    }
  }

  // Trigger notification for COD order
  try {
    const { triggerOrderLifecycleNotifications, triggerLowStockCheck } = await import("@/lib/notifications/outbox");
    await Promise.all([
      triggerOrderLifecycleNotifications({ tenantId, orderId: r.order_id, event: "order_created" }),
      triggerLowStockCheck(tenantId, d.items.map((i) => i.variantId)),
    ]);
  } catch (e) {
    console.error("Failed to enqueue notifications:", e);
  }

  return { ok: true, orderId: r.order_id, orderNumber: r.order_number, totalMillimes: r.total_millimes };
}
