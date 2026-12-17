import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { getCurrentCustomer } from "@/lib/shop/customer";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 3 * 1024 * 1024; // 3MB

export async function POST(req: NextRequest) {
  try {
    const hdrs = await headers();
    const ip = await getClientIpFromHeaders(hdrs);
    const allowed = await checkRateLimit(`review-upload:ip:${ip}`, 60, 12);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    }

    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const customer = await getCurrentCustomer();
    if (!customer) {
      return NextResponse.json({ ok: false, error: "auth_required" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "no_file" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ ok: false, error: "invalid_type" }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: "file_too_large" }, { status: 400 });
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `reviews/${tenant.id}/${customer.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const admin = createAdminClient();
    const { error: uploadErr } = await admin.storage
      .from("product-images")
      .upload(path, bytes, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      console.warn("[reviews-upload] error:", uploadErr.message);
      return NextResponse.json({ ok: false, error: "upload_failed" }, { status: 500 });
    }

    const { data: pub } = admin.storage.from("product-images").getPublicUrl(path);
    return NextResponse.json({ ok: true, url: pub.publicUrl });
  } catch (err) {
    console.warn("[reviews-upload] error:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}
