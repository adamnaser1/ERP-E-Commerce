import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getTenant } from "@/lib/tenant";
import { getCurrentCustomer } from "@/lib/shop/customer";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(""),
  comment: z.string().trim().min(5, "Commentaire trop court (min 5 caractères)").max(1500),
  images: z.array(z.string().url()).max(3).optional().default([]),
});

export async function GET(req: NextRequest) {
  try {
    const tenant = await getTenant();
    const productId = req.nextUrl.searchParams.get("productId");
    if (!tenant || !productId || !z.string().uuid().safeParse(productId).success) {
      return NextResponse.json({ reviews: [], summary: { avg: 0, total: 0, distribution: {} } }, { status: 400 });
    }

    const admin = createAdminClient();
    const customer = await getCurrentCustomer();

    const { data: reviews } = await admin
      .from("product_reviews")
      .select("id, author_name, rating, title, comment, images, is_verified_purchase, created_at, customer_id")
      .eq("tenant_id", tenant.id)
      .eq("product_id", productId)
      .eq("status", "published")
      .order("is_verified_purchase", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);

    const list = reviews ?? [];
    const total = list.length;
    const sum = list.reduce((acc, r) => acc + r.rating, 0);
    const avg = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;

    const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of list) {
      distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    }

    let canReview = false;
    let hasPurchased = false;
    let myReviewId: string | null = null;

    if (customer) {
      canReview = true;
      const existing = list.find((r) => r.customer_id === customer.id);
      if (existing) myReviewId = existing.id;

      // Authoritatively check if customer bought this product
      const { data: verifiedRows } = await admin
        .from("order_items")
        .select("id, orders!inner(id, customer_id, status)")
        .eq("tenant_id", tenant.id)
        .eq("product_id", productId)
        .eq("orders.customer_id", customer.id)
        .in("orders.status", ["confirmed", "shipped", "delivered"])
        .limit(1);

      hasPurchased = (verifiedRows?.length ?? 0) > 0;
    }

    // Strip customer_id from public response
    const safeReviews = list.map(({ customer_id: _cid, ...rest }) => rest);

    return NextResponse.json({
      reviews: safeReviews,
      summary: { avg, total, distribution },
      viewer: { canReview, hasPurchased, myReviewId },
    });
  } catch (err) {
    console.error("Reviews GET error:", err);
    return NextResponse.json({ reviews: [], summary: { avg: 0, total: 0, distribution: {} } }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const customer = await getCurrentCustomer();
    if (!customer) {
      return NextResponse.json({ ok: false, error: "auth_required" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "validation", details: parsed.error.issues[0]?.message },
        { status: 400 }
      );
    }

    const { productId, rating, title, comment, images } = parsed.data;
    const safeImages = images.filter((u) => u.includes(`/product-images/reviews/${tenant.id}/`)).slice(0, 3);
    const admin = createAdminClient();

    // Verify product belongs to tenant
    const { data: prod } = await admin
      .from("products")
      .select("id")
      .eq("id", productId)
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    if (!prod) {
      return NextResponse.json({ ok: false, error: "product_not_found" }, { status: 404 });
    }

    // Authoritative verified purchase check on server
    const { data: verifiedItems } = await admin
      .from("order_items")
      .select("order_id, orders!inner(id, customer_id, status)")
      .eq("tenant_id", tenant.id)
      .eq("product_id", productId)
      .eq("orders.customer_id", customer.id)
      .in("orders.status", ["confirmed", "shipped", "delivered"])
      .limit(1);

    const verifiedOrderId = verifiedItems?.[0]?.order_id ?? null;
    const isVerified = verifiedOrderId !== null;

    // Check if customer already has a review for this product (update or insert)
    const { data: existing } = await admin
      .from("product_reviews")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("product_id", productId)
      .eq("customer_id", customer.id)
      .maybeSingle();

    if (existing) {
      const { error: updErr } = await admin
        .from("product_reviews")
        .update({
          rating,
          title: title || null,
          comment,
          images: safeImages,
          is_verified_purchase: isVerified,
          order_id: verifiedOrderId,
          author_name: customer.fullName,
        })
        .eq("id", existing.id);
      if (updErr) throw updErr;
    } else {
      const { error: insErr } = await admin.from("product_reviews").insert({
        tenant_id: tenant.id,
        product_id: productId,
        customer_id: customer.id,
        order_id: verifiedOrderId,
        author_name: customer.fullName,
        rating,
        title: title || null,
        comment,
        images: safeImages,
        is_verified_purchase: isVerified,
        status: "published",
      });
      if (insErr) throw insErr;
    }

    // Log review_submitted event for analytics
    await admin.rpc("record_store_event", {
      p_tenant: tenant.id,
      p_session: `cust_${customer.id}`,
      p_type: "review_submitted",
      p_path: `/products`,
      p_product_id: productId,
      p_metadata: { rating, is_verified_purchase: isVerified },
    });

    return NextResponse.json({ ok: true, isVerified });
  } catch (err) {
    console.error("Reviews POST error:", err);
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}

