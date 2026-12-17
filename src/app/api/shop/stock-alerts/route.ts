import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional().nullable(),
  channel: z.enum(["email", "whatsapp"]),
  contact: z.string().trim().min(5).max(160),
});

export async function POST(req: NextRequest) {
  try {
    const hdrs = await headers();
    const ip = await getClientIpFromHeaders(hdrs);
    const allowed = await checkRateLimit(`stock-alert:ip:${ip}`, 60, 10);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    }

    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "validation" }, { status: 400 });
    }

    const { productId, variantId, channel, contact } = parsed.data;
    const cleanContact = channel === "whatsapp" ? contact.replace(/[\s.-]/g, "") : contact.toLowerCase();

    if (channel === "email" && !z.string().email().safeParse(cleanContact).success) {
      return NextResponse.json({ ok: false, error: "invalid_email" }, { status: 400 });
    }
    if (channel === "whatsapp" && !/^(\+216|00216)?[0-9]{8}$/.test(cleanContact)) {
      return NextResponse.json({ ok: false, error: "invalid_phone" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: prod } = await admin
      .from("products")
      .select("id")
      .eq("id", productId)
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    if (!prod) {
      return NextResponse.json({ ok: false, error: "product_not_found" }, { status: 404 });
    }

    const { error } = await admin.from("stock_alerts").insert({
      tenant_id: tenant.id,
      product_id: productId,
      variant_id: variantId ?? null,
      channel,
      contact: cleanContact,
      status: "pending",
    });

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ ok: true, alreadySubscribed: true });
      }
      console.warn("[stock-alerts] insert error:", error.message);
      return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.warn("[stock-alerts] error:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
