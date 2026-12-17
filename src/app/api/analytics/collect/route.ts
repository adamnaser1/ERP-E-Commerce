import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      tenantId,
      sessionId,
      eventType = "page_view",
      path = "/",
      productId = null,
      referrer = null,
      deviceType = "mobile",
      governorate = null,
      genderTarget = null,
      metadata = {},
    } = body;

    if (!tenantId || !sessionId) {
      return NextResponse.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }

    const userAgent = req.headers.get("user-agent") || "";
    let detectedDevice = deviceType;
    if (/tablet|ipad/i.test(userAgent)) {
      detectedDevice = "tablet";
    } else if (/mobile|iphone|android/i.test(userAgent)) {
      detectedDevice = "mobile";
    } else if (userAgent) {
      detectedDevice = "desktop";
    }

    // Identify browser and OS
    let browser = "Autre";
    if (/chrome|crios/i.test(userAgent) && !/edge|edg/i.test(userAgent)) browser = "Chrome";
    else if (/safari/i.test(userAgent) && !/chrome/i.test(userAgent)) browser = "Safari";
    else if (/firefox|fxios/i.test(userAgent)) browser = "Firefox";
    else if (/edge|edg/i.test(userAgent)) browser = "Edge";

    let os = "Autre";
    if (/android/i.test(userAgent)) os = "Android";
    else if (/iphone|ipad|ipod/i.test(userAgent)) os = "iOS";
    else if (/windows/i.test(userAgent)) os = "Windows";
    else if (/macintosh|mac os/i.test(userAgent)) os = "macOS";

    const supabase = createAdminClient();
    await supabase.rpc("record_store_event", {
      p_tenant: tenantId,
      p_session: sessionId,
      p_type: eventType,
      p_path: path,
      p_product_id: productId || null,
      p_referrer: referrer || null,
      p_device: detectedDevice,
      p_browser: browser,
      p_os: os,
      p_governorate: governorate || null,
      p_gender: genderTarget || null,
      p_metadata: metadata || {},
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Analytics collection failed:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

