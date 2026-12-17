/**
 * Notifications and Order Lifecycle Test Suite (P04)
 * Run with: node tests/notifications-lifecycle.mjs
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const envPath = resolve(__dirname, "../.env.local");
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("❌ Missing SUPABASE_URL or SUPABASE_SECRET_KEY");
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log("\n🔔 Starting Notifications & Order Lifecycle Tests (P04)\n");

  const testTenantId = "190d545e-3050-4d43-aa65-c6c7b9546919"; // Demo tenant
  const testIdempotencyKey = `test:idemp:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  try {
    // 1. Enqueue notification
    console.log("Test 1: Enqueue notification into outbox");
    const { data: inserted, error: insertErr } = await admin
      .from("notification_outbox")
      .insert({
        tenant_id: testTenantId,
        event: "order_created",
        channel: "email",
        recipient: "test@example.com",
        idempotency_key: testIdempotencyKey,
        payload: { orderNumber: 9999, totalMillimes: 49900 },
        status: "pending",
      })
      .select()
      .single();

    assert(!insertErr && inserted?.id, "Notification inserted with pending status");

    // 2. Test Idempotency (duplicate insert must fail with unique violation 23505)
    console.log("\nTest 2: Idempotency constraint test");
    const { error: duplicateErr } = await admin
      .from("notification_outbox")
      .insert({
        tenant_id: testTenantId,
        event: "order_created",
        channel: "email",
        recipient: "test@example.com",
        idempotency_key: testIdempotencyKey,
        payload: { orderNumber: 9999 },
        status: "pending",
      });

    assert(duplicateErr && duplicateErr.code === "23505", "Duplicate notification blocked by idempotency_key");

    // 3. Test claim_notifications_batch RPC
    console.log("\nTest 3: Batch claim RPC (claim_notifications_batch)");
    const { data: claimed, error: claimErr } = await admin.rpc("claim_notifications_batch", {
      p_limit: 10,
    });

    assert(!claimErr, "Batch claim RPC executed without error");
    const foundClaimed = (claimed || []).find((n) => n.id === inserted?.id);
    assert(foundClaimed && foundClaimed.status === "sending", "Claimed notification transitioned to status 'sending'");

    // 4. Test delivery update (sent)
    console.log("\nTest 4: Update status to sent");
    const { error: updateErr } = await admin
      .from("notification_outbox")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
      })
      .eq("id", inserted.id);

    assert(!updateErr, "Notification marked as sent");

    // 5. Test tenant notification settings
    console.log("\nTest 5: Tenant notification settings");
    const { data: settings, error: settingsErr } = await admin
      .from("tenant_notification_settings")
      .select("*")
      .eq("tenant_id", testTenantId)
      .maybeSingle();

    assert(!settingsErr && settings !== null, "Tenant settings retrieved successfully");
    assert(typeof settings?.notify_order_created === "boolean", "notify_order_created toggle present");
    assert(typeof settings?.whatsapp_enabled === "boolean", "whatsapp_enabled toggle present");

    // 6. Clean up test row
    await admin.from("notification_outbox").delete().eq("id", inserted.id);
    console.log("\n  🧹 Test fixtures cleaned up.");

  } catch (err) {
    console.error("Test error:", err);
    failed++;
  }

  console.log(`\n──────────────────────────────────────────────────`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`──────────────────────────────────────────────────\n`);

  if (failed > 0) process.exit(1);
}

runTests();

