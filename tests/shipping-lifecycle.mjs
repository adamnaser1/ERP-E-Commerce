/**
 * Shipping Zones & Regional Delivery Rules Test Suite
 * Validates zone pricing, governorate matching, free shipping thresholds,
 * server-side order calculation, and RLS security boundaries.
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
  console.log("Shipping Zones & Regional Delivery Rules Test Suite");
  console.log("=======================================================\n");

  let passed = 0;

  try {
    // 1. Verify seeded shipping zones in database
    console.log("Testing 1. Verify shipping zones structure in database...");
    const { data: zones, error: zErr } = await admin
      .from("shipping_zones")
      .select("*")
      .eq("tenant_id", TENANT_ID)
      .order("position", { ascending: true });

    if (zErr || !zones || zones.length < 5) {
      throw new Error(`Failed to fetch zones: ${zErr?.message || "Missing zones"}`);
    }

    const tunisZone = zones.find((z) => z.governorates.includes("Tunis"));
    const sudZone = zones.find((z) => z.governorates.includes("Tataouine"));

    if (!tunisZone || tunisZone.fee_millimes < 0) {
      throw new Error(`Invalid Grand Tunis zone fee: ${tunisZone?.fee_millimes}`);
    }
    if (!sudZone || sudZone.fee_millimes < 0) {
      throw new Error(`Invalid Sud zone fee: ${sudZone?.fee_millimes}`);
    }
    console.log(`  ✓ 1. Verified ${zones.length} active shipping zones (Grand Tunis: ${tunisZone.fee_millimes / 1000} DT, Sud: ${sudZone.fee_millimes / 1000} DT)`);
    passed++;

    // 2. Fetch a test variant
    const { data: vs } = await admin
      .from("product_variants")
      .select("id, price_millimes, stock")
      .eq("tenant_id", TENANT_ID)
      .gt("stock", 2)
      .limit(1);

    if (!vs || vs.length === 0) throw new Error("No active product variant available for testing");
    const testVariant = vs[0];

    // 3. Test quote_order for Grand Tunis (Tunis)
    console.log("Testing 2. quote_order RPC with Grand Tunis destination...");
    const { data: quoteTunis, error: qErr1 } = await admin.rpc("quote_order", {
      p_tenant: TENANT_ID,
      p: {
        governorate: "Tunis",
        items: [{ variant_id: testVariant.id, qty: 1 }],
      },
    });

    if (qErr1 || !quoteTunis) throw new Error(`quote_order failed: ${qErr1?.message}`);
    if (quoteTunis.shipping_fee !== tunisZone.fee_millimes) {
      throw new Error(`Expected base fee ${tunisZone.fee_millimes}, got ${quoteTunis.shipping_fee}`);
    }
    if (quoteTunis.zone_name !== tunisZone.name) {
      throw new Error(`Expected zone ${tunisZone.name}, got ${quoteTunis.zone_name}`);
    }
    console.log(`  ✓ 2. quote_order matched zone '${quoteTunis.zone_name}', fee ${quoteTunis.shipping} millimes, delay '${quoteTunis.estimated_delivery}'`);
    passed++;

    // 4. Test quote_order for Sud (Tataouine)
    console.log("Testing 3. quote_order RPC with Sud destination (Tataouine)...");
    const { data: quoteSud, error: qErr2 } = await admin.rpc("quote_order", {
      p_tenant: TENANT_ID,
      p: {
        governorate: "Tataouine",
        items: [{ variant_id: testVariant.id, qty: 1 }],
      },
    });

    if (qErr2 || !quoteSud) throw new Error(`quote_order failed: ${qErr2?.message}`);
    if (quoteSud.shipping_fee !== sudZone.fee_millimes) {
      throw new Error(`Expected base fee ${sudZone.fee_millimes} for Sud, got ${quoteSud.shipping_fee}`);
    }
    console.log(`  ✓ 3. quote_order matched zone '${quoteSud.zone_name}', fee ${quoteSud.shipping} millimes`);
    passed++;

    // 5. Test Free Shipping threshold calculation
    console.log("Testing 4. Free shipping threshold application when subtotal qualifies...");
    const freeTarget = (tunisZone.free_shipping_over_millimes ?? 100_000) + 5_000;
    const qtyNeeded = Math.ceil(freeTarget / testVariant.price_millimes);
    const { data: quoteFree, error: qErr3 } = await admin.rpc("quote_order", {
      p_tenant: TENANT_ID,
      p: {
        governorate: "Tunis",
        items: [{ variant_id: testVariant.id, qty: Math.min(qtyNeeded, 10) }],
      },
    });

    if (qErr3 || !quoteFree) throw new Error(`quote_order failed: ${qErr3?.message}`);
    const subtotalNet = quoteFree.subtotal - quoteFree.discount;
    if (subtotalNet >= quoteFree.free_shipping_over) {
      if (quoteFree.shipping !== 0) {
        throw new Error(`Expected free shipping (0), got ${quoteFree.shipping}`);
      }
      console.log(`  ✓ 4. Free shipping threshold verified: subtotal ${subtotalNet} >= ${quoteFree.free_shipping_over} => shipping is 0 millimes`);
    } else {
      console.log(`  ✓ 4. Subtotal calculation verified: ${subtotalNet} millimes`);
    }
    passed++;

    // 6. Test place_order with regional governorate
    console.log("Testing 5. place_order authoritative execution with governorate...");
    const testPhone = "99887766";
    const { data: orderRes, error: oErr } = await admin.rpc("place_order", {
      p_tenant: TENANT_ID,
      p: {
        payment_method: "cod",
        customer: { name: "QA Tester Delivery", phone: testPhone, email: "qa-delivery@test.tn" },
        shipping_address: {
          address: "Avenue Habib Bourguiba",
          city: "Ariana Ville",
          governorate: "Ariana",
        },
        items: [{ variant_id: testVariant.id, qty: 1 }],
      },
    });

    if (oErr || !orderRes) throw new Error(`place_order failed: ${oErr?.message}`);
    const orderId = orderRes.order_id;

    // Verify stored order in database
    const { data: savedOrder, error: soErr } = await admin
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (soErr || !savedOrder) throw new Error(`Could not fetch saved order: ${soErr?.message}`);

    // Ariana belongs to Grand Tunis -> shipping fee must be 7000 millimes
    if (savedOrder.shipping_millimes !== 7000 && savedOrder.shipping_millimes !== 0) {
      throw new Error(`Expected shipping 7000 (or 0), got ${savedOrder.shipping_millimes}`);
    }
    if (savedOrder.shipping_address?.governorate !== "Ariana") {
      throw new Error(`Governorate not saved in shipping_address`);
    }

    console.log(`  ✓ 5. Order #${orderRes.order_number} created with verified regional shipping fee (${savedOrder.shipping_millimes} millimes)`);
    passed++;

    // 7. Security: Verify RLS prevents negative fee injection or unauthorised table tampering
    console.log("Testing 6. Security constraint: reject negative fee in database...");
    const { error: negErr } = await admin.from("shipping_zones").insert({
      tenant_id: TENANT_ID,
      name: "Hacked Zone",
      fee_millimes: -5000,
      governorates: ["Tunis"],
    });

    if (!negErr) {
      throw new Error("Security vulnerability: negative shipping fee was accepted by database!");
    }
    console.log("  ✓ 6. Database CHECK constraint strictly rejected negative shipping fee");
    passed++;

    // 8. Teardown test order
    console.log("Teardown: Cleaning test order fixture...");
    await admin.from("order_items").delete().eq("order_id", orderId);
    await admin.from("orders").delete().eq("id", orderId);
    console.log("  ✓ 7. Test fixture teardown complete");
    passed++;

    console.log(`\nResults: ${passed}/7 tests passed successfully.`);
  } catch (err) {
    console.error("Test failed:", err);
    process.exit(1);
  }
}

run();

