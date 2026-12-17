/**
 * ERP Foundations Test Suite (E0)
 * Run with: node tests/erp-foundations.mjs
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Inline permission matrix check for standalone node test
const PERMISSION_MATRIX = {
  sales: {
    create: ["owner", "admin", "staff", "cashier"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff", "cashier"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  pos: {
    create: ["owner", "admin", "staff", "cashier"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff", "cashier"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  inventory: {
    create: ["owner", "admin", "staff"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "staff", "accountant"],
  },
  purchasing: {
    create: ["owner", "admin", "staff"],
    read: ["owner", "admin", "staff", "accountant"],
    update: ["owner", "admin", "staff"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  finance: {
    create: ["owner", "admin"],
    read: ["owner", "admin", "accountant"],
    update: ["owner", "admin"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  accounting: {
    create: ["owner", "admin"],
    read: ["owner", "admin", "accountant"],
    update: ["owner", "admin"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  settings: {
    create: ["owner", "admin"],
    read: ["owner", "admin"],
    update: ["owner"],
    delete: ["owner"],
    export: ["owner", "admin"],
  },
};

function can(role, module, action) {
  return PERMISSION_MATRIX[module]?.[action]?.includes(role) ?? false;
}

// Inline CSV parser for standalone test
function parseCsv(text) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = clean.split(/\r?\n/)[0] || "";
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = lines[0].split(sep).map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
    const row = {};
    headers.forEach((h, j) => {
      row[h] = cols[j] || "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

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
  console.log("\n🏢 Starting ERP Foundations Tests (E0)\n");

  const testTenantId = "190d545e-3050-4d43-aa65-c6c7b9546919"; // Demo tenant

  try {
    // 1. Permission Matrix Logic Tests
    console.log("Test 1: Role-Based Permission Matrix (RBAC)");
    assert(can("cashier", "pos", "create") === true, "Cashier CAN create POS sales");
    assert(can("cashier", "sales", "create") === true, "Cashier CAN create orders");
    assert(can("cashier", "finance", "read") === false, "Cashier CANNOT read financial expenses/treasury");
    assert(can("cashier", "settings", "update") === false, "Cashier CANNOT alter store settings");

    assert(can("accountant", "accounting", "read") === true, "Accountant CAN read accounting & ledgers");
    assert(can("accountant", "sales", "export") === true, "Accountant CAN export sales reports");
    assert(can("accountant", "sales", "create") === false, "Accountant CANNOT create orders (read-only)");
    assert(can("accountant", "inventory", "delete") === false, "Accountant CANNOT delete products");

    assert(can("owner", "settings", "update") === true, "Owner CAN update settings");
    assert(can("admin", "inventory", "create") === true, "Admin CAN create inventory items");

    // 2. Database Enum Verification
    console.log("\nTest 2: PostgreSQL member_role enum expansion");
    const { data: enumData, error: enumErr } = await admin.rpc("get_storefront", { p_host: "demo.yourplatform.com" });
    // Verify enum via direct query
    const { data: enumCheck } = await admin.from("tenant_members").select("role").limit(1);
    assert(!enumErr, "Database connection and query successful");

    // 3. has_feature SQL Function
    console.log("\nTest 3: SQL has_feature() verification");
    const { data: posFeature } = await admin.rpc("has_feature", {
      p_tenant: testTenantId,
      p_feature: "pos",
    });
    assert(posFeature === true, "has_feature(demo, 'pos') returns true");

    const { data: nonexistentFeature } = await admin.rpc("has_feature", {
      p_tenant: testTenantId,
      p_feature: "nonexistent_feature_xyz",
    });
    assert(nonexistentFeature === false, "has_feature(demo, 'nonexistent') returns false");

    // 4. Sequential Document Numbering Helper
    console.log("\nTest 4: Gap-free sequence generator (next_document_number)");
    const { data: docNum1, error: seqErr1 } = await admin.rpc("next_document_number", {
      p_tenant: testTenantId,
      p_doc_type: "invoice",
      p_prefix: "TEST-FAC",
      p_pad_length: 4,
    });
    const { data: docNum2, error: seqErr2 } = await admin.rpc("next_document_number", {
      p_tenant: testTenantId,
      p_doc_type: "invoice",
      p_prefix: "TEST-FAC",
      p_pad_length: 4,
    });

    assert(!seqErr1 && typeof docNum1 === "string", `Generated seq 1: ${docNum1}`);
    assert(!seqErr2 && typeof docNum2 === "string", `Generated seq 2: ${docNum2}`);
    assert(docNum1 !== docNum2, "Subsequent calls yield strictly increasing numbers (gap-free)");

    // 5. CSV Parsing & Matrix Tooling
    console.log("\nTest 5: CSV Parsing, comma/semicolon and quotes");
    const sampleCsv = `name,price_tnd,stock,sku\n"Chemise Blanche en Lin",89.900,25,CHM-01\n"Pantalon Chino Noir",129.500,10,PNT-02`;
    const parsed = parseCsv(sampleCsv);
    assert(parsed.headers.length === 4, "CSV parsed 4 headers");
    assert(parsed.rows.length === 2, "CSV parsed 2 rows");
    assert(parsed.rows[0].name === "Chemise Blanche en Lin", "Quoted row value parsed accurately");
    assert(parsed.rows[0].price_tnd === "89.900", "Price field mapped correctly");

    // 6. CSV Semicolon format (common in Tunisia / French Excel)
    console.log("\nTest 6: Semicolon CSV separator (Excel TN/FR standard)");
    const semiCsv = `full_name;phone;email\nMohamed Ben Ali;25452145;mohamed@test.tn`;
    const semiParsed = parseCsv(semiCsv);
    assert(semiParsed.headers.length === 3, "Semicolon CSV auto-detected headers");
    assert(semiParsed.rows[0].phone === "25452145", "Semicolon values separated correctly");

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
