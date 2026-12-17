import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { getCurrentCustomer } from "@/lib/shop/customer";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const toggleSchema = z.object({
  productId: z.string().uuid(),
  sessionId: z.string().min(3).max(120).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ productIds: [] }, { status: 404 });
    }

    const sessionId = req.nextUrl.searchParams.get("sessionId")?.slice(0, 120) || null;
    const customer = await getCurrentCustomer();
    const admin = createAdminClient();

    let productIds: string[] = [];

    if (customer) {
      const { data } = await admin
        .from("product_wishlists")
        .select("product_id")
        .eq("tenant_id", tenant.id)
        .eq("customer_id", customer.id);
      productIds = (data ?? []).map((r) => r.product_id);
    } else if (sessionId) {
      const { data } = await admin
        .from("product_wishlists")
        .select("product_id")
        .eq("tenant_id", tenant.id)
        .is("customer_id", null)
        .eq("session_id", sessionId);
      productIds = (data ?? []).map((r) => r.product_id);
    }

    return NextResponse.json({ productIds });
  } catch (err) {
    console.error("Wishlist GET error:", err);
    return NextResponse.json({ productIds: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "invalid_input" }, { status: 400 });
    }

    const { productId, sessionId } = parsed.data;
    const customer = await getCurrentCustomer();
    if (!customer && !sessionId) {
      return NextResponse.json({ ok: false, error: "session_required" }, { status: 400 });
    }

    const admin = createAdminClient();

    // Verify product belongs to this tenant and is active
    const { data: prod } = await admin
      .from("products")
      .select("id")
      .eq("id", productId)
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    if (!prod) {
      return NextResponse.json({ ok: false, error: "product_not_found" }, { status: 404 });
    }

    // Check existing wishlist row
    let existingQuery = admin
      .from("product_wishlists")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("product_id", productId);

    if (customer) {
      existingQuery = existingQuery.eq("customer_id", customer.id);
    } else {
      existingQuery = existingQuery.is("customer_id", null).eq("session_id", sessionId!);
    }

    const { data: existing } = await existingQuery.maybeSingle();

    let wishlisted = false;
    if (existing) {
      await admin.from("product_wishlists").delete().eq("id", existing.id);
      wishlisted = false;
    } else {
      await admin.from("product_wishlists").insert({
        tenant_id: tenant.id,
        product_id: productId,
        customer_id: customer ? customer.id : null,
        session_id: customer ? null : sessionId!,
      });
      wishlisted = true;
    }

    // Record analytics event
    await admin.rpc("record_store_event", {
      p_tenant: tenant.id,
      p_session: sessionId || `cust_${customer?.id}`,
      p_type: wishlisted ? "wishlist_add" : "wishlist_remove",
      p_path: `/products`,
      p_product_id: productId,
      p_metadata: { customer_id: customer?.id ?? null },
    });

    // Return updated like count for this product
    const { count } = await admin
      .from("product_wishlists")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant.id)
      .eq("product_id", productId);

    return NextResponse.json({ ok: true, wishlisted, likesCount: count ?? 0 });
  } catch (err) {
    console.error("Wishlist POST error:", err);
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}

