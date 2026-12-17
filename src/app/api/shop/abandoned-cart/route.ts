import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  sessionKey: z.string().trim().min(6).max(100),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  customerEmail: z.string().trim().max(254).optional(),
  items: z
    .array(
      z.object({
        name: z.string().max(200),
        qty: z.number().int().min(1).max(100),
        lineTotal: z.number().nonnegative().optional(),
      })
    )
    .min(1)
    .max(50),
  subtotalMillimes: z.number().int().nonnegative(),
});

export async function POST(req: NextRequest) {
  try {
    const hdrs = await headers();
    const ip = await getClientIpFromHeaders(hdrs);
    const allowed = await checkRateLimit(`abandoned-cart:ip:${ip}`, 60, 15);
    if (!allowed) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ ok: false }, { status: 404 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const d = parsed.data;
    const cleanPhone = (d.customerPhone ?? "").replace(/[\s.-]/g, "");
    const cleanEmail = (d.customerEmail ?? "").trim().toLowerCase();
    const hasContact = cleanPhone.length >= 8 || cleanEmail.includes("@");
    if (!hasContact) {
      return NextResponse.json({ ok: false, error: "no_contact" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("abandoned_carts")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("session_key", d.sessionKey)
      .neq("status", "recovered")
      .maybeSingle();

    if (existing) {
      await admin
        .from("abandoned_carts")
        .update({
          customer_name: d.customerName || null,
          customer_phone: cleanPhone || null,
          customer_email: cleanEmail || null,
          items: d.items,
          subtotal_millimes: d.subtotalMillimes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
    } else {
      await admin.from("abandoned_carts").insert({
        tenant_id: tenant.id,
        session_key: d.sessionKey,
        customer_name: d.customerName || null,
        customer_phone: cleanPhone || null,
        customer_email: cleanEmail || null,
        items: d.items,
        subtotal_millimes: d.subtotalMillimes,
        status: "abandoned",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.warn("[abandoned-cart] error:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
