import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Load environment variables from .env.local
const envFile = readFileSync(".env.local", "utf8");
const env = {};
for (const line of envFile.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx !== -1) {
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
  }
}

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const tenantId = "190d545e-3050-4d43-aa65-c6c7b9546919";

console.log("=======================================================");
console.log("Analytics & Traffic Intelligence Test Suite");
console.log("=======================================================\n");

let passed = 0;

try {
  // Test 1: Record a store event via RPC
  console.log("Testing 1. Record store event via RPC...");
  const testSession = "test_sess_" + Math.random().toString(36).slice(2, 8);
  const { data: eventId, error: evErr } = await admin.rpc("record_store_event", {
    p_tenant: tenantId,
    p_session: testSession,
    p_type: "page_view",
    p_path: "/fr/products/chemise",
    p_referrer: "https://l.instagram.com/",
    p_device: "mobile",
    p_gender: "women",
  });

  assert.ok(!evErr, `Failed to record event: ${evErr?.message}`);
  assert.ok(eventId, "Event ID should be returned");
  console.log("  ✓ 1. Event successfully recorded:", eventId);
  passed++;

  // Test 2: Verify Event in database
  console.log("Testing 2. Verify event in store_events table...");
  const { data: evRow, error: rowErr } = await admin
    .from("store_events")
    .select("*")
    .eq("id", eventId)
    .single();

  assert.ok(!rowErr, `Failed to query event row: ${rowErr?.message}`);
  assert.equal(evRow.session_id, testSession);
  assert.equal(evRow.device_type, "mobile");
  assert.equal(evRow.gender_target, "women");
  console.log("  ✓ 2. Event verified in store_events table with exact metadata");
  passed++;

  // Test 3: get_analytics_overview RPC
  console.log("Testing 3. Query get_analytics_overview...");
  const now = new Date();
  const start = new Date();
  start.setDate(now.getDate() - 30);

  const { data: overview, error: ovErr } = await admin.rpc("get_analytics_overview", {
    p_tenant: tenantId,
    p_start: start.toISOString(),
    p_end: now.toISOString(),
  });

  assert.ok(!ovErr, `Failed to get analytics overview: ${ovErr?.message}`);
  assert.ok(overview.visitors > 0, "Visitors count should be > 0");
  assert.ok(overview.revenue_millimes >= 0, "Revenue should be non-negative");
  assert.ok(overview.conversion_rate >= 0, "Conversion rate should be >= 0");
  console.log(`  ✓ 3. Overview verified: ${overview.visitors} visitors, ${overview.orders_count} orders, ${overview.conversion_rate}% conversion`);
  passed++;

  // Test 4: get_analytics_traffic RPC (Devices, Sources, Demographics, Governorates)
  console.log("Testing 4. Query get_analytics_traffic...");
  const { data: traffic, error: trErr } = await admin.rpc("get_analytics_traffic", {
    p_tenant: tenantId,
    p_start: start.toISOString(),
    p_end: now.toISOString(),
  });

  assert.ok(!trErr, `Failed to get traffic breakdown: ${trErr?.message}`);
  assert.ok(Array.isArray(traffic.devices), "Devices should be an array");
  assert.ok(Array.isArray(traffic.sources), "Sources should be an array");
  assert.ok(Array.isArray(traffic.gender), "Gender segments should be an array");
  assert.ok(Array.isArray(traffic.governorates), "Governorates should be an array");
  assert.ok(Array.isArray(traffic.time_series), "Time series should be an array");

  const mobileDev = traffic.devices.find((d) => d.device === "mobile");
  assert.ok(mobileDev, "Mobile device should be present in devices breakdown");

  const instaSrc = traffic.sources.find((s) => s.source === "Instagram");
  assert.ok(instaSrc, "Instagram source should be present in traffic sources");

  const womenSeg = traffic.gender.find((g) => g.segment.includes("Femme"));
  assert.ok(womenSeg, "Women gender segment should be present in demographics");

  console.log(`  ✓ 4. Traffic breakdown verified: ${traffic.devices.length} devices, ${traffic.sources.length} sources, ${traffic.gender.length} audience segments, ${traffic.governorates.length} governorates`);
  passed++;

  // Test 5: get_analytics_products RPC (Funnel Views -> Cart Adds -> Orders -> Conversion %)
  console.log("Testing 5. Query get_analytics_products...");
  const { data: productsFunnel, error: pfErr } = await admin.rpc("get_analytics_products", {
    p_tenant: tenantId,
    p_start: start.toISOString(),
    p_end: now.toISOString(),
    p_limit: 10,
  });

  assert.ok(!pfErr, `Failed to get products funnel: ${pfErr?.message}`);
  assert.ok(Array.isArray(productsFunnel), "Products funnel should be an array");
  assert.ok(productsFunnel.length > 0, "Products funnel should return items");

  const topProd = productsFunnel[0];
  assert.ok(topProd.name, "Top product should have a name");
  assert.ok(topProd.views >= 0, "Views should be >= 0");
  assert.ok(topProd.cart_adds >= 0, "Cart adds should be >= 0");
  console.log(`  ✓ 5. Product funnel verified: Top product '${topProd.name}' (${topProd.views} views, ${topProd.cart_adds} cart adds, ${topProd.orders} orders)`);
  passed++;

  // Test 6: Premium feature flag verification
  console.log("Testing 6. Verify analytics feature flag in tenant_features...");
  const { data: featureRow } = await admin
    .from("tenant_features")
    .select("enabled")
    .eq("tenant_id", tenantId)
    .eq("feature", "analytics")
    .single();

  assert.equal(featureRow?.enabled, true, "Analytics feature flag should be enabled");
  console.log("  ✓ 6. Premium feature flag 'analytics' is active for tenant");
  passed++;

  // Test 7: Clean up single test event
  console.log("Teardown: Cleaning single test fixture...");
  await admin.from("store_events").delete().eq("id", eventId);
  console.log("  ✓ 7. Test teardown complete");
  passed++;

  console.log(`\nResults: ${passed}/7 tests passed.`);
} catch (err) {
  console.error("Test failed with error:", err);
  process.exit(1);
}

