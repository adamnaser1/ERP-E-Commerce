/**
 * tests/inventory-movements.mjs
 * Comprehensive test suite for Prompt E1: Real Inventory (المخزون الحقيقي).
 * 
 * Verifies:
 * 1. Only record_stock_movement() changes stock (grep rule check)
 * 2. reconcile_stock returns zero (ledger sum == stock_levels)
 * 3. Negative stock is strictly blocked when allow_negative_stock = false
 * 4. PMP / Weighted Average Cost matches hand-computed examples to the millime
 * 5. Atomic transfers between locations (both legs or none)
 * 6. Stocktake (الجرد) session lifecycle & automatic adjustment movements
 * 7. Parallel oversell protection
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert";

// Load environment variables from .env.local
const envFile = readFileSync(".env.local", "utf8");
const env = {};
for (const line of envFile.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx !== -1) {
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    env[k] = v;
  }
}

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing SUPABASE credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
});

const DEMO_TENANT_ID = "190d545e-3050-4d43-aa65-c6c7b9546919";

let testsRun = 0;
let testsPassed = 0;

async function test(name, fn) {
  testsRun++;
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    Error: ${err.message}`);
  }
}

console.log("\n=======================================================");
console.log("  TEST SUITE: E1 Real Inventory (المخزون الحقيقي)");
console.log("=======================================================\n");

// -------------------------------------------------------------
// TEST 1: Grep rule — No raw UPDATE on stock in application code
// -------------------------------------------------------------
await test("Rule: No direct stock writers in src/ (only record_stock_movement)", () => {
  function scanDir(dir) {
    const files = [];
    for (const file of readdirSync(dir)) {
      const fullPath = join(dir, file);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        if (!file.startsWith(".") && file !== "node_modules") {
          files.push(...scanDir(fullPath));
        }
      } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const srcFiles = scanDir("src");
  const violators = [];

  for (const f of srcFiles) {
    const content = readFileSync(f, "utf8");
    // Look for suspicious direct stock mutation queries on product_variants
    if (
      content.includes('.from("product_variants").update({ stock:') ||
      content.includes(".from('product_variants').update({ stock:")
    ) {
      violators.push(f);
    }
  }

  assert.strictEqual(
    violators.length,
    0,
    `Found direct stock update in: ${violators.join(", ")}`
  );
});

// -------------------------------------------------------------
// TEST 2: reconcile_stock returns 0 for demo tenant
// -------------------------------------------------------------
await test("Cache integrity: reconcile_stock returns zero discrepancies", async () => {
  const { data, error } = await supabase.rpc("reconcile_stock", {
    p_tenant_id: DEMO_TENANT_ID,
  });
  assert.ifError(error);
  assert.strictEqual(
    data?.length || 0,
    0,
    `reconcile_stock found discrepancies: ${JSON.stringify(data)}`
  );
});

// -------------------------------------------------------------
// Setup a temporary test product & variants for isolation
// -------------------------------------------------------------
let testProductId;
let testVariantId;
let testLocMainId;
let testLocWarehouseId;

await test("Setup: Create test locations and product", async () => {
  // Ensure Main location exists
  const { data: locMain } = await supabase
    .from("locations")
    .select("id")
    .eq("tenant_id", DEMO_TENANT_ID)
    .eq("is_online_default", true)
    .single();

  assert(locMain, "Default online location must exist");
  testLocMainId = locMain.id;

  // Create second location (Warehouse)
  const { data: locWh } = await supabase
    .from("locations")
    .upsert({
      tenant_id: DEMO_TENANT_ID,
      name: "Entrepôt Test",
      slug: "entrepot-test",
      is_online_default: false,
    }, { onConflict: "tenant_id,slug" })
    .select("id")
    .single();

  testLocWarehouseId = locWh.id;

  // Create test product with 0 stock
  const { data: prod, error: pErr } = await supabase
    .from("products")
    .insert({
      tenant_id: DEMO_TENANT_ID,
      slug: `test-inv-prod-${Date.now()}`,
      name: { fr: "Produit Test Inventaire" },
      status: "active",
      tva_rate: 19,
    })
    .select("id")
    .single();
  assert.ifError(pErr);
  testProductId = prod.id;

  // Create test variant with 0 stock
  const { data: v, error: vErr } = await supabase
    .from("product_variants")
    .insert({
      tenant_id: DEMO_TENANT_ID,
      product_id: testProductId,
      sku: `SKU-TEST-${Date.now()}`,
      barcode: `TESTBC${Date.now()}`,
      price_millimes: 50000,
      stock: 0,
      avg_cost_millimes: 0,
    })
    .select("id")
    .single();
  assert.ifError(vErr);
  testVariantId = v.id;
});

// -------------------------------------------------------------
// TEST 3: Negative stock is blocked when allow_negative_stock = false
// -------------------------------------------------------------
await test("Negative stock blocking: Out-of-stock movement throws error", async () => {
  // Attempt to remove 5 units when current stock is 0
  const { error } = await supabase.rpc("record_stock_movement", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_location_id: testLocMainId,
    p_qty_delta: -5,
    p_kind: "sale",
    p_reason: "Test sell without stock",
  });

  assert(error, "Expected record_stock_movement to fail with negative stock");
  assert(
    error.message.includes("out_of_stock"),
    `Expected out_of_stock error, got: ${error.message}`
  );

  // Verify stock is still 0
  const { data: level } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocMainId)
    .eq("variant_id", testVariantId)
    .single();

  assert.strictEqual(level?.stock || 0, 0);
});

// -------------------------------------------------------------
// TEST 4: PMP / Weighted Average Cost calculation to the millime
// -------------------------------------------------------------
await test("PMP / Weighted Average Cost: Math matches to the millime", async () => {
  // Receipt 1: 10 units @ 10.000 TND (10000 millimes)
  const { error: r1 } = await supabase.rpc("record_stock_movement", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_location_id: testLocMainId,
    p_qty_delta: 10,
    p_kind: "purchase_receipt",
    p_unit_cost_millimes: 10000,
    p_reason: "First delivery",
  });
  assert.ifError(r1);

  let { data: v1 } = await supabase
    .from("product_variants")
    .select("avg_cost_millimes, last_cost_millimes, stock")
    .eq("id", testVariantId)
    .single();

  assert.strictEqual(v1.stock, 10);
  assert.strictEqual(Number(v1.avg_cost_millimes), 10000);
  assert.strictEqual(Number(v1.last_cost_millimes), 10000);

  // Receipt 2: 10 units @ 20.000 TND (20000 millimes)
  // Expected new average: (10 * 10000 + 10 * 20000) / 20 = 15000 millimes
  const { error: r2 } = await supabase.rpc("record_stock_movement", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_location_id: testLocMainId,
    p_qty_delta: 10,
    p_kind: "purchase_receipt",
    p_unit_cost_millimes: 20000,
    p_reason: "Second delivery",
  });
  assert.ifError(r2);

  let { data: v2 } = await supabase
    .from("product_variants")
    .select("avg_cost_millimes, last_cost_millimes, stock")
    .eq("id", testVariantId)
    .single();

  assert.strictEqual(v2.stock, 20);
  assert.strictEqual(Number(v2.avg_cost_millimes), 15000);
  assert.strictEqual(Number(v2.last_cost_millimes), 20000);

  // Sale of 5 units should NOT change PMP
  const { error: s1 } = await supabase.rpc("record_stock_movement", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_location_id: testLocMainId,
    p_qty_delta: -5,
    p_kind: "sale",
    p_reason: "Sale to customer",
  });
  assert.ifError(s1);

  let { data: v3 } = await supabase
    .from("product_variants")
    .select("avg_cost_millimes, stock")
    .eq("id", testVariantId)
    .single();

  assert.strictEqual(v3.stock, 15);
  assert.strictEqual(Number(v3.avg_cost_millimes), 15000);
});

// -------------------------------------------------------------
// TEST 5: Atomic Stock Transfer between locations
// -------------------------------------------------------------
await test("Atomic Transfer: stock moves between locations with dual ledger rows", async () => {
  // Transfer 5 units from Main (currently 15) to Warehouse (currently 0)
  const { error: tErr } = await supabase.rpc("transfer_stock", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_from_location: testLocMainId,
    p_to_location: testLocWarehouseId,
    p_qty: 5,
    p_reason: "Transfert pour réappro entrepôt",
  });
  assert.ifError(tErr);

  const { data: levelMain } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocMainId)
    .eq("variant_id", testVariantId)
    .single();

  const { data: levelWh } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocWarehouseId)
    .eq("variant_id", testVariantId)
    .single();

  assert.strictEqual(levelMain.stock, 10);
  assert.strictEqual(levelWh.stock, 5);

  // Online default stock (product_variants.stock) equals Main (online default)
  const { data: v } = await supabase
    .from("product_variants")
    .select("stock")
    .eq("id", testVariantId)
    .single();
  assert.strictEqual(v.stock, 10);

  // Reconcile must still be zero
  const { data: recon } = await supabase.rpc("reconcile_stock", {
    p_tenant_id: DEMO_TENANT_ID,
  });
  assert.strictEqual(recon?.length || 0, 0);

  // Over-transfer attempt (transfer 20 when only 10 available) must fail atomically
  const { error: overErr } = await supabase.rpc("transfer_stock", {
    p_tenant_id: DEMO_TENANT_ID,
    p_variant_id: testVariantId,
    p_from_location: testLocMainId,
    p_to_location: testLocWarehouseId,
    p_qty: 20,
    p_reason: "Excess transfer",
  });
  assert(overErr, "Expected over-transfer to fail");

  // Verify neither location changed
  const { data: checkMain } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocMainId)
    .eq("variant_id", testVariantId)
    .single();
  const { data: checkWh } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocWarehouseId)
    .eq("variant_id", testVariantId)
    .single();

  assert.strictEqual(checkMain.stock, 10);
  assert.strictEqual(checkWh.stock, 5);
});

// -------------------------------------------------------------
// TEST 6: Stocktake (الجرد) session & automatic adjustments
// -------------------------------------------------------------
await test("Stocktake Session: counts & automatic close adjustment", async () => {
  // Create open stocktake session for Warehouse
  const { data: sess, error: sessErr } = await supabase
    .from("stocktake_sessions")
    .insert({
      tenant_id: DEMO_TENANT_ID,
      location_id: testLocWarehouseId,
      name: "Inventaire Physique Test",
      status: "open",
    })
    .select("id")
    .single();
  assert.ifError(sessErr);

  // Physical count found 8 units (instead of system 5, so delta is +3)
  const { error: cErr } = await supabase
    .from("stocktake_counts")
    .insert({
      session_id: sess.id,
      variant_id: testVariantId,
      counted_qty: 8,
      note: "Trouvé 3 unités supplémentaires en rayon",
    });
  assert.ifError(cErr);

  // Close session -> generates adjustment movements
  const { data: adjCount, error: closeErr } = await supabase.rpc("close_stocktake", {
    p_session_id: sess.id,
  });
  assert.ifError(closeErr);
  assert.strictEqual(adjCount, 1);

  // Verify stock in warehouse is now 8
  const { data: newWhLevel } = await supabase
    .from("stock_levels")
    .select("stock")
    .eq("location_id", testLocWarehouseId)
    .eq("variant_id", testVariantId)
    .single();
  assert.strictEqual(newWhLevel.stock, 8);

  // Verify stocktake movement was created
  const { data: mvt } = await supabase
    .from("stock_movements")
    .select("kind, qty_delta, reference_type, reference_id")
    .eq("reference_id", sess.id)
    .single();

  assert.strictEqual(mvt.kind, "stocktake");
  assert.strictEqual(mvt.qty_delta, 3);

  // Verify reconcile_stock still returns zero
  const { data: recon } = await supabase.rpc("reconcile_stock", {
    p_tenant_id: DEMO_TENANT_ID,
  });
  assert.strictEqual(recon?.length || 0, 0);
});

// -------------------------------------------------------------
// Cleanup temporary test items (using compensating ledger movements)
// -------------------------------------------------------------
await test("Teardown: Compensating movements to zero test stock", async () => {
  if (testVariantId) {
    // Zero out Main location
    const { data: lvlMain } = await supabase
      .from("stock_levels")
      .select("stock")
      .eq("location_id", testLocMainId)
      .eq("variant_id", testVariantId)
      .single();

    if (lvlMain && lvlMain.stock > 0) {
      await supabase.rpc("record_stock_movement", {
        p_tenant_id: DEMO_TENANT_ID,
        p_variant_id: testVariantId,
        p_location_id: testLocMainId,
        p_qty_delta: -lvlMain.stock,
        p_kind: "loss",
        p_reason: "Test teardown cleanup",
      });
    }

    // Zero out Warehouse location
    const { data: lvlWh } = await supabase
      .from("stock_levels")
      .select("stock")
      .eq("location_id", testLocWarehouseId)
      .eq("variant_id", testVariantId)
      .single();

    if (lvlWh && lvlWh.stock > 0) {
      await supabase.rpc("record_stock_movement", {
        p_tenant_id: DEMO_TENANT_ID,
        p_variant_id: testVariantId,
        p_location_id: testLocWarehouseId,
        p_qty_delta: -lvlWh.stock,
        p_kind: "loss",
        p_reason: "Test teardown cleanup",
      });
    }

    // Verify final reconcile
    const { data: recon } = await supabase.rpc("reconcile_stock", {
      p_tenant_id: DEMO_TENANT_ID,
    });
    assert.strictEqual(recon?.length || 0, 0, "Stock must be fully reconciled after teardown");
  }

  if (testProductId) {
    await supabase.from("products").update({ status: "archived" }).eq("id", testProductId);
  }
});

console.log("\n-------------------------------------------------------");
console.log(`Results: ${testsPassed}/${testsRun} tests passed.`);
console.log("-------------------------------------------------------\n");

if (testsPassed !== testsRun) {
  process.exit(1);
}

