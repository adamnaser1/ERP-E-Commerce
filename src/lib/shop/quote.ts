import "server-only";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant";
import { getCurrentCustomer } from "./customer";
import type { Quote, QuoteResult } from "./types";

const schema = z.object({
  items: z.array(z.object({ variantId: z.string().uuid(), qty: z.number().int().min(1).max(100) })).min(1).max(50),
  promoCode: z.string().trim().max(30).optional(),
  governorate: z.string().trim().max(50).optional(),
  loyaltyPoints: z.number().int().min(0).max(1000000).optional(),
});

/** Exact cart totals computed by the database (same maths as the real order). The shop comes from the domain. */
export async function quoteCart(input: unknown): Promise<QuoteResult> {
  const tenant = await getTenant();
  if (!tenant) return { ok: false, error: "unknown_shop" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const customer = await getCurrentCustomer();
  const isMember = !!customer;

  const { data, error } = await createAdminClient().rpc("quote_order", {
    p_tenant: tenant.id,
    p: {
      locale: await getLocale(),
      promo_code: parsed.data.promoCode || null,
      governorate: parsed.data.governorate || null,
      is_member: isMember,
      customer_id: customer?.id || null,
      loyalty_points: customer ? (parsed.data.loyaltyPoints ?? 0) : 0,
      items: parsed.data.items.map((i) => ({ variant_id: i.variantId, qty: i.qty })),
    },
  });
  if (error || !data) {
    console.error("quote_order failed", error?.message);
    return { ok: false, error: "failed" };
  }
  return { ok: true, quote: data as Quote };
}
