/**
 * Storefront Wishlist, Verified Reviews & Engagement Analytics Test Suite
 * Tests product_wishlists, product_reviews (verified purchase & constraints),
 * store_events (clicks, likes, page_duration), and get_engagement_analytics RPC.
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const TENANT_ID = "190d545e-3050-4d43-aa65-c6c7b9546919"; // Fashion Era

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Missing SUPABASE env vars");
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

async function run() {
  console.log("=======================================================");
  console.log("Wishlist, Verified Reviews & Engagement Analytics Suite");
  console.log("=======================================================\n");

  let passed = 0;
  const createdEventIds = [];
  let createdWishlistId = null;
  let createdReviewId = null;

  try {
    // Fetch a real product
    const { data: prod, error: pErr } = await admin
      .from("products")
      .select("id, slug")
      .eq("tenant_id", TENANT_ID)
      .eq("status", "active")
      .limit(1)
      .single();

    if (pErr || !prod) throw new Error(`No active product found: ${pErr?.message}`);

    // 1. Test guest wishlist insert + unique constraint
    console.log("Testing 1. Guest wishlist persistence & uniqueness constraint...");
    const testSession = `qa_wish_${Date.now()}`;
    const { data: wishRow, error: wErr } = await admin
      .from("product_wishlists")
      .insert({
        tenant_id: TENANT_ID,
        product_id: prod.id,
        session_id: testSession,
      })
      .select("id")
      .single();

    if (wErr || !wishRow) throw new Error(`Wishlist insert failed: ${wErr?.message}`);
    createdWishlistId = wishRow.id;

    // Duplicate check
    const { error: dupErr } = await admin.from("product_wishlists").insert({
      tenant_id: TENANT_ID,
      product_id: prod.id,
      session_id: testSession,
    });
    if (!dupErr) throw new Error("Duplicate wishlist entry should have been rejected");
    console.log("  ✓ 1. Wishlist row inserted and duplicate session like blocked by unique index");
    passed++;

    // 2. Test product_reviews constraints & verified purchase flag
    console.log("Testing 2. Verified product review creation & rating constraint...");
    const { data: revRow, error: rErr } = await admin
      .from("product_reviews")
      .insert({
        tenant_id: TENANT_ID,
        product_id: prod.id,
        author_name: "QA Verified Buyer",
        rating: 5,
        title: "Qualité exceptionnelle",
        comment: "Tissu magnifique et coupe parfaite, livraison rapide à Tunis.",
        is_verified_purchase: true,
        status: "published",
      })
      .select("id, is_verified_purchase")
      .single();

    if (rErr || !revRow) throw new Error(`Review insert failed: ${rErr?.message}`);
    createdReviewId = revRow.id;

    // Invalid rating (> 5) must fail CHECK constraint
    const { error: badRatingErr } = await admin.from("product_reviews").insert({
      tenant_id: TENANT_ID,
      product_id: prod.id,
      author_name: "Bad Rating",
      rating: 6,
      comment: "Should fail",
    });
    if (!badRatingErr) throw new Error("Rating 6 should be rejected by CHECK (1..5)");
    console.log("  ✓ 2. Verified review saved and invalid rating (6) rejected by DB constraint");
    passed++;

    // 3. Test new store_events types: product_click, wishlist_add, page_duration
    console.log("Testing 3. Record product_click, wishlist_add & page_duration events...");
    const evTypes = [
      { type: "product_click", path: `/products/${prod.slug}`, pid: prod.id, meta: {} },
      { type: "wishlist_add", path: "/products", pid: prod.id, meta: {} },
      { type: "page_duration", path: `/products/${prod.slug}`, pid: prod.id, meta: { duration_sec: 95 } },
    ];

    for (const ev of evTypes) {
      const { data: evId, error: evErr } = await admin.rpc("record_store_event", {
        p_tenant: TENANT_ID,
        p_session: testSession,
        p_type: ev.type,
        p_path: ev.path,
        p_product_id: ev.pid,
        p_metadata: ev.meta,
      });
      if (evErr || !evId) throw new Error(`record_store_event (${ev.type}) failed: ${evErr?.message}`);
      createdEventIds.push(evId);
    }
    console.log("  ✓ 3. All 3 engagement event types recorded cleanly via RPC");
    passed++;

    // 4. Test get_engagement_analytics RPC
    console.log("Testing 4. Query get_engagement_analytics RPC...");
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 30);

    const { data: eng, error: engErr } = await admin.rpc("get_engagement_analytics", {
      p_tenant: TENANT_ID,
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    });

    if (engErr || !eng) throw new Error(`get_engagement_analytics failed: ${engErr?.message}`);
    if (!Array.isArray(eng.hourly_activity) || eng.hourly_activity.length !== 24) {
      throw new Error(`Expected 24 hourly buckets, got ${eng.hourly_activity?.length}`);
    }
    if (!eng.journey_flow || typeof eng.journey_flow.visitors !== "number") {
      throw new Error("Missing journey_flow metrics");
    }
    if (eng.total_wishlists < 1 || eng.total_reviews < 1) {
      throw new Error(`Expected >= 1 wishlist and review, got ${eng.total_wishlists}/${eng.total_reviews}`);
    }
    if (!Array.isArray(eng.most_clicked_products) || eng.most_clicked_products.length === 0) {
      throw new Error("Expected non-empty most_clicked_products");
    }
    if (!Array.isArray(eng.most_liked_products) || eng.most_liked_products.length === 0) {
      throw new Error("Expected non-empty most_liked_products");
    }
    console.log(
      `  ✓ 4. Engagement RPC verified: avg_time=${eng.avg_time_on_site_sec}s, wishlists=${eng.total_wishlists}, reviews=${eng.total_reviews} (${eng.avg_store_rating}★), 24h buckets=24`
    );
    passed++;

    // 5. Teardown test fixtures
    console.log("Teardown: Cleaning test wishlist, review & events...");
    if (createdWishlistId) await admin.from("product_wishlists").delete().eq("id", createdWishlistId);
    if (createdReviewId) await admin.from("product_reviews").delete().eq("id", createdReviewId);
    if (createdEventIds.length > 0) {
      await admin.from("store_events").delete().in("id", createdEventIds);
    }
    console.log("  ✓ 5. Test fixtures cleaned up");
    passed++;

    console.log("\n=======================================================");
    console.log(`ALL ${passed}/5 WISHLIST, REVIEWS & ENGAGEMENT TESTS PASSED! ✅`);
    console.log("=======================================================\n");
  } catch (err) {
    console.error("\n❌ Test failed:", err);
    if (createdWishlistId) await admin.from("product_wishlists").delete().eq("id", createdWishlistId);
    if (createdReviewId) await admin.from("product_reviews").delete().eq("id", createdReviewId);
    if (createdEventIds.length > 0) await admin.from("store_events").delete().in("id", createdEventIds);
    process.exit(1);
  }
}

run();

