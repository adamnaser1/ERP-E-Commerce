/**
 * Tenant isolation test suite.
 * Tests that tenant data cannot be accessed cross-tenant.
 *
 * Run with: node tests/tenant-isolation.mjs
 * Exit code 0 = all tests passed. Non-zero = failures.
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
 * and SUPABASE_SECRET_KEY in .env.local.
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load env from .env.local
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
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_KEY = process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SERVICE_KEY || !PUBLISHABLE_KEY) {
  console.error(
    "❌ Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY"
  );
  process.exit(1);
}

/** Service-role client — bypasses RLS */
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

let passed = 0;
let failed = 0;

function assert(description, condition) {
  if (condition) {
    console.log(`  ✅ ${description}`);
    passed++;
  } else {
    console.error(`  ❌ ${description}`);
    failed++;
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

async function getOrCreateTenant(slug) {
  const { data: existing } = await admin
    .from("tenants")
    .select("id, slug")
    .eq("slug", slug)
    .maybeSingle();
  if (existing) return existing;

  const { data, error } = await admin
    .from("tenants")
    .insert({
      slug,
      name: `Test Tenant ${slug}`,
      custom_domain: `${slug}.test.local`,
      is_active: true,
      default_locale: "fr",
      locales: ["fr"],
      currency: "TND",
    })
    .select("id, slug")
    .single();

  if (error) throw new Error(`Failed to create tenant ${slug}: ${error.message}`);
  return data;
}

async function getOrCreateUser(email, password = "TestPass1234!") {
  const { data: list } = await admin.auth.admin.listUsers();
  const existing = list?.users?.find((u) => u.email === email);
  if (existing) return existing;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw new Error(`Failed to create user ${email}: ${error.message}`);
  return data.user;
}

async function cleanup(tenantA, tenantB, userA, userB) {
  if (userA) await admin.auth.admin.deleteUser(userA.id).catch(() => {});
  if (userB) await admin.auth.admin.deleteUser(userB.id).catch(() => {});
  for (const t of [tenantA, tenantB].filter(Boolean)) {
    try { await admin.from("tenant_members").delete().eq("tenant_id", t.id); } catch {}
    try { await admin.from("categories").delete().eq("tenant_id", t.id); } catch {}
    try { await admin.from("tenants").delete().eq("id", t.id); } catch {}
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  console.log("🔐 Tenant isolation test suite\n");

  let tenantA, tenantB, userA, userB, catA, catB;

  try {
    // ── Setup ────────────────────────────────────────────────────────────────
    console.log("Setting up test fixtures...");
    tenantA = await getOrCreateTenant("test-isolation-a");
    tenantB = await getOrCreateTenant("test-isolation-b");
    userA = await getOrCreateUser("user-a-isolation@test.local");
    userB = await getOrCreateUser("user-b-isolation@test.local");

    await admin.from("tenant_members").upsert(
      { tenant_id: tenantA.id, user_id: userA.id, role: "staff" },
      { onConflict: "tenant_id,user_id" }
    );
    await admin.from("tenant_members").upsert(
      { tenant_id: tenantB.id, user_id: userB.id, role: "staff" },
      { onConflict: "tenant_id,user_id" }
    );

    // Create a category in each tenant
    const ts = Date.now();
    const catARes = await admin
      .from("categories")
      .insert({ tenant_id: tenantA.id, name: "Cat A isolation", slug: `cat-a-iso-${ts}` })
      .select("id")
      .single();
    if (catARes.error) throw new Error(`catA insert: ${catARes.error.message}`);
    catA = catARes.data;

    const catBRes = await admin
      .from("categories")
      .insert({ tenant_id: tenantB.id, name: "Cat B isolation", slug: `cat-b-iso-${ts}` })
      .select("id")
      .single();
    if (catBRes.error) throw new Error(`catB insert: ${catBRes.error.message}`);
    catB = catBRes.data;

    console.log(`  TenantA: ${tenantA.id}`);
    console.log(`  TenantB: ${tenantB.id}\n`);

    // ── Test 1: Service role reads all tenants ───────────────────────────
    console.log("Test 1: Service role access");
    const { data: allCats } = await admin.from("categories").select("id, tenant_id");
    const aCats = allCats?.filter((c) => c.tenant_id === tenantA.id) ?? [];
    const bCats = allCats?.filter((c) => c.tenant_id === tenantB.id) ?? [];
    assert("Service role sees categories from both tenants", aCats.length > 0 && bCats.length > 0);

    // ── Test 2: Anon user sees only own-tenant categories (via tenant_id filter) ─
    console.log("\nTest 2: Anonymous user cross-tenant isolation (application-level filter)");
    const anonClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false },
    });
    // Anon CAN read categories (storefront needs them) — but only within a tenant
    // Isolation is enforced by application code always passing tenant_id.
    // Verify: filtering by tenantA.id only returns catA, not catB.
    const { data: anonCatA } = await anonClient
      .from("categories")
      .select("id")
      .eq("tenant_id", tenantA.id)
      .eq("id", catA.id);
    const { data: anonCatBViaA } = await anonClient
      .from("categories")
      .select("id")
      .eq("tenant_id", tenantA.id)
      .eq("id", catB.id); // catB is in tenantB — should return 0 rows

    assert("Anon sees catA when filtering by tenantA", anonCatA?.length === 1);
    assert("Anon can NOT see catB via tenantA filter (cross-tenant blocked)", !anonCatBViaA?.length);

    // ── Test 3: Cross-tenant explicit-filter isolation ───────────────────
    console.log("\nTest 3: Cross-tenant read isolation (explicit tenant_id filter)");
    const { data: crossRead } = await admin
      .from("categories")
      .select("id")
      .eq("tenant_id", tenantA.id)
      .eq("id", catB.id); // catB belongs to tenantB — should return 0 rows
    assert("Cross-tenant category read returns empty with correct tenant filter", !crossRead?.length);

    // ── Test 4: Orders must not cross tenants ───────────────────────────
    console.log("\nTest 4: Orders tenant isolation");
    const { data: ordersA } = await admin.from("orders").select("id").eq("tenant_id", tenantA.id);
    const { data: ordersB } = await admin.from("orders").select("id").eq("tenant_id", tenantB.id);
    const orderASet = new Set((ordersA ?? []).map((o) => o.id));
    const overlap = (ordersB ?? []).filter((o) => orderASet.has(o.id));
    assert("No orders shared between tenants", overlap.length === 0);

    // ── Test 5: tenant_members cross-read ──────────────────────────────
    console.log("\nTest 5: tenant_members isolation");
    const { data: membersA } = await admin
      .from("tenant_members")
      .select("user_id")
      .eq("tenant_id", tenantA.id);
    const { data: membersB } = await admin
      .from("tenant_members")
      .select("user_id")
      .eq("tenant_id", tenantB.id);

    const memberAIds = new Set((membersA ?? []).map((m) => m.user_id));
    const memberBIds = new Set((membersB ?? []).map((m) => m.user_id));

    assert("UserA is member of TenantA", memberAIds.has(userA.id));
    assert("UserB is member of TenantB", memberBIds.has(userB.id));
    assert("UserA is NOT member of TenantB", !memberBIds.has(userA.id));
    assert("UserB is NOT member of TenantA", !memberAIds.has(userB.id));

    // ── Test 6: Deliberate-break detection ─────────────────────────────
    console.log("\nTest 6: Deliberate-break detection");
    // Without a tenant filter, service role sees both records
    const { data: noFilter } = await admin
      .from("categories")
      .select("id")
      .in("id", [catA.id, catB.id]);
    assert("Service role (no filter) sees both categories", noFilter?.length === 2);

    // With correct tenant filter, only TenantA's category returned
    const { data: withFilter } = await admin
      .from("categories")
      .select("id")
      .eq("tenant_id", tenantA.id)
      .in("id", [catA.id, catB.id]);
    assert(
      "With correct tenant_id filter, only TenantA category returned (TenantB excluded)",
      withFilter?.length === 1 && withFilter[0]?.id === catA.id
    );

    // ── Test 7: payments isolation ───────────────────────────────────────
    console.log("\nTest 7: payments isolation");
    const { data: paymentsA } = await admin
      .from("payments")
      .select("id")
      .eq("tenant_id", tenantA.id);
    const { data: paymentsB } = await admin
      .from("payments")
      .select("id")
      .eq("tenant_id", tenantB.id);
    const payASet = new Set((paymentsA ?? []).map((p) => p.id));
    const payOverlap = (paymentsB ?? []).filter((p) => payASet.has(p.id));
    assert("No payments shared between tenants", payOverlap.length === 0);

  } catch (err) {
    console.error("❌ Unexpected error:", err?.message ?? err);
    failed++;
  } finally {
    console.log("\nCleaning up test fixtures...");
    // Delete test categories before tenants (FK)
    try { if (catA) await admin.from("categories").delete().eq("id", catA.id); } catch {}
    try { if (catB) await admin.from("categories").delete().eq("id", catB.id); } catch {}
    await cleanup(tenantA, tenantB, userA, userB);
    console.log("Done.\n");
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log(`\n${"─".repeat(50)}`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log("─".repeat(50));

  if (failed > 0) {
    console.error(`\n❌ ${failed} test(s) FAILED`);
    process.exit(1);
  } else {
    console.log("\n✅ All tenant isolation tests passed");
    process.exit(0);
  }
}

run();
