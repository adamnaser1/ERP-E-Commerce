"use server";
import { headers } from "next/headers";
import { placeOrder, type PlaceOrderResult } from "@/lib/checkout";
import { quoteCart } from "@/lib/shop/quote";
import type { QuoteResult } from "@/lib/shop/types";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { getTenant } from "@/lib/tenant";

export async function quoteAction(input: unknown): Promise<QuoteResult> {
  // Rate limit quote endpoint: 60/min per IP (it's called on every cart change)
  const hdrs = await headers();
  const ip = await getClientIpFromHeaders(hdrs);
  const allowed = await checkRateLimit(`quote:ip:${ip}`, 60, 60);
  if (!allowed) return { ok: false, error: "failed" };
  return quoteCart(input);
}

export async function placeOrderAction(input: unknown): Promise<PlaceOrderResult> {
  const hdrs = await headers();
  const ip = await getClientIpFromHeaders(hdrs);
  const tenant = await getTenant();

  // Rate limit: 5 orders per 60s per IP, 20 per tenant (prevents scripted spam)
  const [ipAllowed, tenantAllowed] = await Promise.all([
    checkRateLimit(`checkout:ip:${ip}`, 60, 5),
    tenant
      ? checkRateLimit(`checkout:tenant:${tenant.id}`, 60, 50)
      : Promise.resolve(true),
  ]);

  if (!ipAllowed || !tenantAllowed) {
    return { ok: false, error: "failed" };
  }

  // Verify Turnstile if token provided (graceful: missing token bypassed in dev)
  const rawInput = input as Record<string, unknown> | null;
  const turnstileToken = typeof rawInput?.turnstileToken === "string"
    ? rawInput.turnstileToken
    : undefined;

  const turnstileOk = await verifyTurnstile(turnstileToken);
  if (!turnstileOk) return { ok: false, error: "failed" };

  return placeOrder(input);
}
