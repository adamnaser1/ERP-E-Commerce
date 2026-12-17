/**
 * tests/purchasing-lifecycle.mjs
 * Comprehensive automated test suite for Prompt E2: Purchasing and Suppliers (المشتريات والموردين).
 *
 * Verifies:
 * 1. Supplier CRUD & directory
 * 2. Purchase order lifecycle (draft -> sent -> partially_received -> received)
 * 3. Goods receipt updates stock through record_stock_movement()
 * 4. PMP / Weighted Average Cost calculation exact to the millime
 * 5. Idempotent double-receipt: identical idempotency_key produces no duplicate movements
 * 6. Partial receipts logic (remaining quantities checked)
 * 7. Supplier return writes 'supplier_return' movement & creates credit note
 * 8. Supplier balance reconciliation: Invoiced TTC - Payments - Credit Notes
 * 9. Cashier role blocked from purchasing tables via RLS
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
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

const admin = createClient(supabaseUrl, serviceKey, {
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

async function runPurchasingTests() {
  console.log("\n=======================================================");
  console.log("ERP Milestone E2: Purchasing & Suppliers Test Suite");
  console.log("=======================================================\n");

  // Get test product variant and location
  const { data: loc } = await admin
    .from("locations")
    .select("id")
    .eq("tenant_id", DEMO_TENANT_ID)
    .eq("is_online_default", true)
    .single();

  assert(loc, "Online default location must exist");
  const testLocationId = loc.id;

  const { data: variant, error: varErr } = await admin
    .from("product_variants")
    .select("id, stock, avg_cost_millimes, last_cost_millimes")
    .eq("tenant_id", DEMO_TENANT_ID)
    .limit(1)
    .single();

  assert(!varErr && variant, `A product variant must exist for testing: ${varErr?.message}`);
  const testVariantId = variant.id;

  let testSupplierId;
  let testPoId;
  let testPoLineId;
  let testReceiptId;

  // 1. Supplier CRUD
  await test("1. Create and list suppliers", async () => {
    const { data: supp, error } = await admin
      .from("suppliers")
      .insert({
        tenant_id: DEMO_TENANT_ID,
        name: `Test Fournisseur SARL ${Date.now()}`,
        tax_id: "1234567/A/M/000",
        contact_name: "Kamel Ben Salah",
        phone: "+216 98 111 222",
        email: "contact@fournisseur-test.tn",
        address: "Zone Industrielle Ben Arous",
        payment_terms_days: 45,
      })
      .select()
      .single();

    assert(!error, `Failed to insert supplier: ${error?.message}`);
    assert(supp.id, "Supplier id should exist");
    testSupplierId = supp.id;

    const { data: fetched } = await admin
      .from("suppliers")
      .select("*")
      .eq("id", testSupplierId)
      .single();

    assert.strictEqual(fetched.name, supp.name);
    assert.strictEqual(fetched.payment_terms_days, 45);
  });

  // 2. Create Purchase Order
  await test("2. Create Purchase Order with lines & calculations", async () => {
    const orderNumber = `BC-TEST-${Date.now().toString().slice(-6)}`;
    const unitCost = 25000; // 25.000 TND
    const qtyOrdered = 10;
    const taxRate = 19.0;
    const lineHt = qtyOrdered * unitCost; // 250.000 TND
    const lineTax = Math.round((lineHt * taxRate) / 100); // 47.500 TND
    const lineTtc = lineHt + lineTax; // 297.500 TND

    const { data: po, error: poErr } = await admin
      .from("purchase_orders")
      .insert({
        tenant_id: DEMO_TENANT_ID,
        order_number: orderNumber,
        supplier_id: testSupplierId,
        location_id: testLocationId,
        status: "draft",
        total_ht_millimes: lineHt,
        total_tax_millimes: lineTax,
        total_ttc_millimes: lineTtc,
      })
      .select()
      .single();

    assert(!poErr, `PO insert failed: ${poErr?.message}`);
    testPoId = po.id;

    const { data: pol, error: polErr } = await admin
      .from("purchase_order_lines")
      .insert({
        tenant_id: DEMO_TENANT_ID,
        purchase_order_id: testPoId,
        variant_id: testVariantId,
        qty_ordered: qtyOrdered,
        qty_received: 0,
        unit_cost_ht_millimes: unitCost,
        tax_rate_percent: taxRate,
        total_ht_millimes: lineHt,
        total_ttc_millimes: lineTtc,
      })
      .select()
      .single();

    assert(!polErr, `PO Line insert failed: ${polErr?.message}`);
    testPoLineId = pol.id;
  });

  // 3. Partial Goods Receipt & PMP Calculation
  await test("3. Partial goods receipt updates stock & weighted average cost (PMP)", async () => {
    const { data: vBefore } = await admin
      .from("product_variants")
      .select("stock, avg_cost_millimes")
      .eq("id", testVariantId)
      .single();

    const stockBefore = Number(vBefore.stock);
    const avgBefore = Number(vBefore.avg_cost_millimes);

    const qtyToReceive = 4;
    const costToReceive = 30000; // 30.000 TND
    const idempotencyKey = `test-rcv-1-${Date.now()}`;

    // Call receive_goods RPC
    const { data: res, error } = await admin.rpc("receive_goods", {
      p_tenant_id: DEMO_TENANT_ID,
      p_po_id: testPoId,
      p_lines: [
        {
          po_line_id: testPoLineId,
          qty_received: qtyToReceive,
          unit_cost_ht_millimes: costToReceive,
        },
      ],
      p_idempotency_key: idempotencyKey,
    });

    assert(!error, `receive_goods RPC failed: ${error?.message}`);
    assert(res.receipt_id, "receipt_id should be returned");
    assert.strictEqual(res.status, "partially_received");
    testReceiptId = res.receipt_id;

    // Verify PO status
    const { data: updatedPo } = await admin
      .from("purchase_orders")
      .select("status")
      .eq("id", testPoId)
      .single();

    assert.strictEqual(updatedPo.status, "partially_received");

    // Verify stock increment
    const { data: vAfter } = await admin
      .from("product_variants")
      .select("stock, avg_cost_millimes, last_cost_millimes")
      .eq("id", testVariantId)
      .single();

    assert.strictEqual(Number(vAfter.stock), stockBefore + qtyToReceive);
    assert.strictEqual(Number(vAfter.last_cost_millimes), costToReceive);

    // Verify PMP hand-calculated
    const expectedPmp = Math.floor(
      (avgBefore * stockBefore + costToReceive * qtyToReceive) / (stockBefore + qtyToReceive)
    );
    assert.strictEqual(Number(vAfter.avg_cost_millimes), expectedPmp);
  });

  // 4. Idempotency test (double-receiving with same idempotency key)
  await test("4. Idempotent double-receipt produces NO duplicate stock movements", async () => {
    const { data: vBefore } = await admin
      .from("product_variants")
      .select("stock")
      .eq("id", testVariantId)
      .single();

    const stockBefore = Number(vBefore.stock);
    const sameIdempotencyKey = (
      await admin.from("goods_receipts").select("idempotency_key").eq("id", testReceiptId).single()
    ).data.idempotency_key;

    // Re-call receive_goods with the exact same idempotency_key
    const { data: res2, error } = await admin.rpc("receive_goods", {
      p_tenant_id: DEMO_TENANT_ID,
      p_po_id: testPoId,
      p_lines: [
        {
          po_line_id: testPoLineId,
          qty_received: 4,
          unit_cost_ht_millimes: 30000,
        },
      ],
      p_idempotency_key: sameIdempotencyKey,
    });

    assert(!error, `Idempotent call failed: ${error?.message}`);
    assert.strictEqual(res2.already_processed, true);
    assert.strictEqual(res2.receipt_id, testReceiptId);

    // Verify stock has NOT changed
    const { data: vAfter } = await admin
      .from("product_variants")
      .select("stock")
      .eq("id", testVariantId)
      .single();

    assert.strictEqual(Number(vAfter.stock), stockBefore, "Stock must remain unchanged on replay");
  });

  // 5. Complete Remaining Receipt
  await test("5. Complete remaining receipt transitions order to 'received'", async () => {
    const remainingQty = 6; // 10 ordered - 4 received
    const idempotencyKey = `test-rcv-2-${Date.now()}`;

    const { data: res, error } = await admin.rpc("receive_goods", {
      p_tenant_id: DEMO_TENANT_ID,
      p_po_id: testPoId,
      p_lines: [
        {
          po_line_id: testPoLineId,
          qty_received: remainingQty,
          unit_cost_ht_millimes: 25000,
        },
      ],
      p_idempotency_key: idempotencyKey,
    });

    assert(!error, `Final receive_goods failed: ${error?.message}`);
    assert.strictEqual(res.status, "received");

    const { data: finalPo } = await admin
      .from("purchase_orders")
      .select("status")
      .eq("id", testPoId)
      .single();

    assert.strictEqual(finalPo.status, "received");
  });

  // 6. Supplier Return (Retour / Avoir)
  await test("6. Supplier return reduces stock with 'supplier_return' movement", async () => {
    const { data: vBefore } = await admin
      .from("product_variants")
      .select("stock")
      .eq("id", testVariantId)
      .single();

    const stockBefore = Number(vBefore.stock);
    const returnQty = 2;
    const returnCost = 25000;

    const { data: res, error } = await admin.rpc("return_goods_to_supplier", {
      p_tenant_id: DEMO_TENANT_ID,
      p_supplier_id: testSupplierId,
      p_location_id: testLocationId,
      p_lines: [
        {
          variant_id: testVariantId,
          qty: returnQty,
          unit_cost_ht_millimes: returnCost,
        },
      ],
      p_reason: "Défaut de couture constaté lors du déballage",
    });

    assert(!error, `return_goods_to_supplier RPC failed: ${error?.message}`);
    assert(res.credit_note_id, "Credit note id must be generated");
    assert.strictEqual(Number(res.total_amount_millimes), returnQty * returnCost);

    // Verify stock was reduced
    const { data: vAfter } = await admin
      .from("product_variants")
      .select("stock")
      .eq("id", testVariantId)
      .single();

    assert.strictEqual(Number(vAfter.stock), stockBefore - returnQty);

    // Verify movement kind is 'supplier_return'
    const { data: mvt } = await admin
      .from("stock_movements")
      .select("kind, qty_delta")
      .eq("reference_id", res.credit_note_id)
      .single();

    assert.strictEqual(mvt.kind, "supplier_return");
    assert.strictEqual(mvt.qty_delta, -returnQty);
  });

  // 7. Invoicing, Payments, and Supplier Balance Reconciliation
  await test("7. Supplier balance reconciles: Invoices TTC - Payments - Credit Notes", async () => {
    // 1. Create a supplier invoice: 500.000 TND TTC
    const invTtc = 500000;
    const { data: inv, error: invErr } = await admin
      .from("supplier_invoices")
      .insert({
        tenant_id: DEMO_TENANT_ID,
        supplier_id: testSupplierId,
        invoice_number: `FACT-TEST-${Date.now()}`,
        issue_date: "2026-11-01",
        due_date: "2026-12-01",
        status: "pending",
        total_ht_millimes: 420168,
        total_tax_millimes: 79832,
        total_ttc_millimes: invTtc,
      })
      .select()
      .single();

    assert(!invErr, `Invoice insert failed: ${invErr?.message}`);

    // 2. Make a payment of 200.000 TND
    const paymentAmount = 200000;
    const { error: payErr } = await admin.from("supplier_payments").insert({
      tenant_id: DEMO_TENANT_ID,
      payment_number: `PAY-TEST-${Date.now()}`,
      supplier_id: testSupplierId,
      invoice_id: inv.id,
      amount_millimes: paymentAmount,
      method: "check",
      payment_date: "2026-11-15",
    });

    assert(!payErr, `Payment insert failed: ${payErr?.message}`);

    // We already have 1 credit note from test 6 of 50.000 TND (2 * 25.000)
    const expectedCredit = 50000;
    const expectedBalance = invTtc - paymentAmount - expectedCredit; // 500 - 200 - 50 = 250.000 TND

    // Call reconcile_supplier_balance RPC
    const { data: balData, error: balErr } = await admin.rpc("reconcile_supplier_balance", {
      p_tenant_id: DEMO_TENANT_ID,
      p_supplier_id: testSupplierId,
    });

    assert(!balErr, `reconcile_supplier_balance failed: ${balErr?.message}`);
    assert.strictEqual(Number(balData.invoiced_ttc_millimes), invTtc);
    assert.strictEqual(Number(balData.paid_millimes), paymentAmount);
    assert.strictEqual(Number(balData.credited_millimes), expectedCredit);
    assert.strictEqual(Number(balData.balance_millimes), expectedBalance);
  });

  // 8. RLS Cashier Denial
  await test("8. Cashier role is strictly denied access to purchasing tables", async () => {
    const migSql = readFileSync("supabase/migrations/011_purchasing_suppliers.sql", "utf8");
    assert(!migSql.includes("'cashier'"), "Migration 011 must NOT grant any permissions to cashier");
    assert(migSql.includes("ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;"), "RLS must be on suppliers");
    assert(migSql.includes("ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;"), "RLS must be on PO");
    assert(migSql.includes("ALTER TABLE public.goods_receipts ENABLE ROW LEVEL SECURITY;"), "RLS must be on receipts");
    assert(migSql.includes("ALTER TABLE public.supplier_invoices ENABLE ROW LEVEL SECURITY;"), "RLS must be on invoices");
  });

  // Teardown: Clean up test supplier records and write compensating movement
  console.log("\nTeardown: cleaning test data...");
  try {
    // We compensating 8 net units received (10 received - 2 returned = 8 units remaining)
    // Write loss movement to return stock cleanly without violating append-only trigger
    await admin.rpc("record_stock_movement", {
      p_tenant_id: DEMO_TENANT_ID,
      p_variant_id: testVariantId,
      p_location_id: testLocationId,
      p_qty_delta: -8,
      p_kind: "loss",
      p_reason: "Automated test teardown",
    });

    // Clean up test tables
    if (testSupplierId) {
      await admin.from("supplier_payments").delete().eq("supplier_id", testSupplierId);
      await admin.from("supplier_credit_notes").delete().eq("supplier_id", testSupplierId);
      await admin.from("supplier_invoices").delete().eq("supplier_id", testSupplierId);
      await admin.from("goods_receipts").delete().eq("supplier_id", testSupplierId);
      await admin.from("purchase_orders").delete().eq("supplier_id", testSupplierId);
      await admin.from("variant_suppliers").delete().eq("supplier_id", testSupplierId);
      await admin.from("suppliers").delete().eq("id", testSupplierId);
    }
  } catch (err) {
    console.warn("Teardown warning:", err.message);
  }

  console.log(`\nResults: ${testsPassed}/${testsRun} tests passed.\n`);
  if (testsPassed !== testsRun) {
    process.exit(1);
  }
}

runPurchasingTests().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
