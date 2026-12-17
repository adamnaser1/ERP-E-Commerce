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
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    env[k] = v;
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

console.log("=======================================================");
console.log("ERP Milestone E3: Point of Sale (POS) Test Suite");
console.log("=======================================================\n");

async function runTests() {
  // 1. Get Demo Tenant & Locations
  const { data: tenant, error: tenantErr } = await admin
    .from("tenants")
    .select("id, name")
    .eq("slug", "demo")
    .single();

  assert(!tenantErr && tenant, "Demo tenant must exist");
  const tenantId = tenant.id;

  const { data: loc } = await admin
    .from("locations")
    .select("id, name")
    .eq("tenant_id", tenantId)
    .eq("is_online_default", true)
    .single();

  assert(loc, "Default location must exist");
  const locationId = loc.id;

  // Find variant with stock at this location, or replenish
  let { data: sl } = await admin
    .from("stock_levels")
    .select("variant_id, stock")
    .eq("tenant_id", tenantId)
    .eq("location_id", locationId)
    .gt("stock", 2)
    .limit(1)
    .maybeSingle();

  let variantId = sl?.variant_id;
  if (!variantId) {
    const { data: firstV } = await admin
      .from("product_variants")
      .select("id")
      .eq("tenant_id", tenantId)
      .limit(1)
      .single();
    variantId = firstV.id;
    await admin.rpc("record_stock_movement", {
      p_tenant_id: tenantId,
      p_variant_id: variantId,
      p_location_id: locationId,
      p_qty_delta: 25,
      p_kind: "purchase_receipt",
      p_unit_cost_millimes: 25000,
      p_reason: "Test replenish",
      p_actor_id: null,
      p_reference_type: null,
      p_reference_id: null,
    });
  }

  let { data: variant } = await admin
    .from("product_variants")
    .select("id, product_id, price_millimes, stock, avg_cost_millimes")
    .eq("id", variantId)
    .single();

  assert(variant, "A product variant must exist for POS testing");

  // Ensure customer exists
  let { data: customer } = await admin
    .from("customers")
    .select("id, full_name, current_credit_balance_millimes, credit_limit_millimes")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();

  if (!customer) {
    const { data: newCust, error: cErr } = await admin
      .from("customers")
      .insert({
        tenant_id: tenantId,
        full_name: "Client Test POS",
        phone: "+21698111222",
        credit_limit_millimes: 100_000,
        current_credit_balance_millimes: 0,
      })
      .select()
      .single();
    if (cErr) console.error("Customer insert error:", cErr);
    customer = newCust;
  }
  assert(customer, "A customer must exist for credit testing");

  // Get test user (admin actor)
  const { data: userMember } = await admin
    .from("tenant_members")
    .select("user_id")
    .eq("tenant_id", tenantId)
    .limit(1)
    .single();
  const actorId = userMember.user_id;

  console.log("Tenant:", tenant.name, `(${tenantId})`);
  console.log("Location:", loc.name, `(${locationId})`);
  console.log("Actor ID:", actorId);

  // -------------------------------------------------------------
  // Test 1: Register setup and Open Cash Session
  // -------------------------------------------------------------
  console.log("\n  Testing 1. Register setup & Cash Session open...");
  let { data: reg } = await admin
    .from("registers")
    .select("id, code, name")
    .eq("tenant_id", tenantId)
    .eq("code", "POS-TEST")
    .maybeSingle();

  if (!reg) {
    const { data: newReg, error: regErr } = await admin
      .from("registers")
      .insert({
        tenant_id: tenantId,
        location_id: locationId,
        name: "Caisse de Test",
        code: "POS-TEST",
        is_active: true,
      })
      .select()
      .single();
    assert(!regErr, `Register insert failed: ${regErr?.message}`);
    reg = newReg;
  }

  // Ensure no lingering open session on this register
  const { data: lingering } = await admin
    .from("cash_sessions")
    .select("id")
    .eq("register_id", reg.id)
    .eq("status", "open");

  for (const s of lingering ?? []) {
    await admin.from("cash_sessions").update({ status: "closed" }).eq("id", s.id);
  }

  // Open new session with 100.000 TND float
  const openingFloat = 100_000;
  const { data: sessionId, error: openErr } = await admin.rpc("open_cash_session", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_opening_float_millimes: openingFloat,
    p_denominations: { "50 DT": 2 },
    p_actor_id: actorId,
  });

  assert(!openErr, `open_cash_session RPC failed: ${openErr?.message}`);
  assert(sessionId, "open_cash_session must return session ID");

  // Verify duplicate open session raises error
  const { error: dupErr } = await admin.rpc("open_cash_session", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_opening_float_millimes: openingFloat,
    p_actor_id: actorId,
  });
  assert(dupErr, "Opening a second session on same register must fail");
  console.log("  ✓ 1. Register setup, opening float, and duplicate prevention validated");

  // -------------------------------------------------------------
  // Test 2: Standard POS Sale with Inventory Deduction
  // -------------------------------------------------------------
  console.log("\n  Testing 2. POS Sale with canonical stock deduction...");
  const initialStock = Number(variant.stock);
  const qtyToSell = 1;
  const itemPrice = Number(variant.price_millimes);

  const { data: sale1, error: sale1Err } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: qtyToSell }],
    p_payments: [{ method: "cash", amount_millimes: itemPrice }],
    p_customer_id: null,
    p_idempotency_key: `pos-test-1-${Date.now()}`,
    p_actor_id: actorId,
  });

  assert(!sale1Err, `create_pos_sale failed: ${sale1Err?.message}`);
  assert(sale1.order_id, "Sale must produce an order ID");
  assert(sale1.receipt_number.startsWith("TK-"), "Receipt number must have TK- prefix");
  assert.equal(sale1.total_ttc_millimes, itemPrice, "Total TTC must match item price");

  // Verify stock decremented
  const { data: vAfter } = await admin
    .from("product_variants")
    .select("stock")
    .eq("id", variant.id)
    .single();
  assert.equal(Number(vAfter.stock), initialStock - qtyToSell, "Stock must decrement by sold quantity");

  // Verify order details
  const { data: orderRow } = await admin
    .from("orders")
    .select("channel, register_id, cash_session_id, receipt_number, payment_status")
    .eq("id", sale1.order_id)
    .single();
  assert.equal(orderRow.channel, "pos", "Order channel must be 'pos'");
  assert.equal(orderRow.payment_status, "paid", "POS sale order must be paid");
  console.log("  ✓ 2. POS sale completed, stock decremented, and ticket TK- generated");

  // -------------------------------------------------------------
  // Test 3: Split Payment (Cash + Card TPE) & Change Calculation
  // -------------------------------------------------------------
  console.log("\n  Testing 3. Split Payment (Cash + Card) and Change Calculation...");
  const halfCash = Math.floor(itemPrice / 2);
  const tenderCash = halfCash + 5_000; // Customer hands extra 5 DT
  const remainingCard = itemPrice - halfCash;

  const { data: sale2, error: sale2Err } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: 1 }],
    p_payments: [
      { method: "cash", amount_millimes: tenderCash },
      { method: "card", amount_millimes: remainingCard, reference: "TPE-AUTH-999" },
    ],
    p_idempotency_key: `pos-test-2-${Date.now()}`,
    p_actor_id: actorId,
  });

  assert(!sale2Err, `Split sale failed: ${sale2Err?.message}`);
  assert.equal(sale2.change_due_millimes, 5_000, "Change due must be exactly 5.000 TND");

  // Verify order payments
  const { data: payments } = await admin
    .from("order_payments")
    .select("method, amount_millimes, reference")
    .eq("order_id", sale2.order_id);
  assert.equal(payments.length, 2, "Must record 2 split payment rows");
  console.log("  ✓ 3. Split payment (Cash + Card) & change calculation verified");

  // -------------------------------------------------------------
  // Test 4: Customer Credit (Ájel), Limits & Repayment
  // -------------------------------------------------------------
  console.log("\n  Testing 4. Customer Credit (Ájel / آجل), Limit Checks & Repayment...");

  // Set credit limit to 2x item price
  const allowedLimit = itemPrice * 2;
  await admin
    .from("customers")
    .update({ credit_limit_millimes: allowedLimit, current_credit_balance_millimes: 0 })
    .eq("id", customer.id);

  // Buy on credit (1 item)
  const { data: saleCredit, error: creditErr } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: 1 }],
    p_payments: [{ method: "credit", amount_millimes: itemPrice }],
    p_customer_id: customer.id,
    p_idempotency_key: `pos-credit-${Date.now()}`,
    p_actor_id: actorId,
  });
  assert(!creditErr, `Credit sale failed: ${creditErr?.message}`);

  // Verify customer balance updated
  const { data: custAfterSale } = await admin
    .from("customers")
    .select("current_credit_balance_millimes")
    .eq("id", customer.id)
    .single();
  assert.equal(Number(custAfterSale.current_credit_balance_millimes), itemPrice, "Customer balance must equal credit purchase");

  // Verify ledger entry
  const { data: ledgerEntries } = await admin
    .from("customer_ledger_entries")
    .select("entry_type, amount_millimes, balance_after_millimes")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false })
    .limit(1);
  assert.equal(ledgerEntries[0].entry_type, "credit_sale");
  assert.equal(Number(ledgerEntries[0].amount_millimes), itemPrice);

  // Test exceeding limit (limit set to itemPrice, now attempting another purchase)
  await admin.from("customers").update({ credit_limit_millimes: itemPrice }).eq("id", customer.id);
  const { error: overLimitErr } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: 1 }],
    p_payments: [{ method: "credit", amount_millimes: itemPrice }],
    p_customer_id: customer.id,
    p_actor_id: actorId,
  });
  assert(overLimitErr, "Credit sale exceeding customer limit must fail");

  // Receive partial payment (e.g. 10.000 TND) in cash
  const paymentReceived = Math.min(10_000, itemPrice);
  const { data: payReceipt, error: payErr } = await admin.rpc("receive_customer_payment", {
    p_tenant_id: tenantId,
    p_customer_id: customer.id,
    p_session_id: sessionId,
    p_amount_millimes: paymentReceived,
    p_method: "cash",
    p_reference: "Règlement partiel",
    p_actor_id: actorId,
  });
  assert(!payErr, `receive_customer_payment failed: ${payErr?.message}`);
  assert.equal(Number(payReceipt.new_balance_millimes), itemPrice - paymentReceived, "Customer balance must be reduced");
  console.log("  ✓ 4. Customer credit ledger, limit enforcement, and debt repayment verified");

  // -------------------------------------------------------------
  // Test 5: Petty Cash Movements (Cash In / Cash Out)
  // -------------------------------------------------------------
  console.log("\n  Testing 5. Cash In & Cash Out movements...");
  const { data: txIn, error: inErr } = await admin.rpc("cash_in_out", {
    p_tenant_id: tenantId,
    p_session_id: sessionId,
    p_type: "cash_in",
    p_amount_millimes: 30_000,
    p_reason: "Apport monnaie 30 DT",
    p_actor_id: actorId,
  });
  assert(!inErr && txIn, "Cash in must succeed");

  const { data: txOut, error: outErr } = await admin.rpc("cash_in_out", {
    p_tenant_id: tenantId,
    p_session_id: sessionId,
    p_type: "cash_out",
    p_amount_millimes: 10_000,
    p_reason: "Achat fournitures",
    p_actor_id: actorId,
  });
  assert(!outErr && txOut, "Cash out must succeed");
  console.log("  ✓ 5. Cash In (30 DT) & Cash Out (10 DT) recorded and tracked");

  // -------------------------------------------------------------
  // Test 6: Discount Limit Enforcement (>10% requires manager)
  // -------------------------------------------------------------
  console.log("\n  Testing 6. Discount limit enforcement...");
  const discount20Pct = Math.round(itemPrice * 0.2); // 20% discount
  const { error: discErr } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: 1 }],
    p_payments: [{ method: "cash", amount_millimes: itemPrice - discount20Pct }],
    p_discount_millimes: discount20Pct,
    p_discount_reason: "Grande remise",
    p_actor_id: actorId,
    p_manager_id: null, // No manager approval
  });
  assert(discErr, "Discount > 10% without manager approval must fail");

  // With manager approval, it succeeds
  const { data: discOk, error: discOkErr } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: reg.id,
    p_session_id: sessionId,
    p_items: [{ variant_id: variant.id, qty: 1 }],
    p_payments: [{ method: "cash", amount_millimes: itemPrice - discount20Pct }],
    p_discount_millimes: discount20Pct,
    p_discount_reason: "Grande remise approuvée",
    p_actor_id: actorId,
    p_manager_id: actorId, // Manager approves
  });
  assert(!discOkErr && discOk, "Discount > 10% with manager approval must succeed");
  console.log("  ✓ 6. Cashier discount threshold (10%) and manager override verified");

  // -------------------------------------------------------------
  // Test 7: Z-Report Reconciliation & Close Cash Session
  // -------------------------------------------------------------
  console.log("\n  Testing 7. Z-Report generation & Cash Session close...");
  const { data: zReport, error: zErr } = await admin.rpc("reconcile_cash_session", {
    p_tenant_id: tenantId,
    p_session_id: sessionId,
  });
  assert(!zErr, `reconcile_cash_session failed: ${zErr?.message}`);
  assert(Number(zReport.sales_count) >= 4, "Must count at least 4 sales in this session");
  assert(Number(zReport.cash_in_millimes) >= 30_000, "Cash in must include manual cash in and debt repayments");
  assert(Number(zReport.cash_out_millimes) === 10_000, "Cash out must equal 10.000");
  assert(Number(zReport.expected_cash_millimes) > openingFloat, "Expected cash must include sales + net cash movements");

  // Close session with matching counted cash
  const counted = Number(zReport.expected_cash_millimes);
  const { data: closeRes, error: closeErr } = await admin.rpc("close_cash_session", {
    p_tenant_id: tenantId,
    p_session_id: sessionId,
    p_counted_cash_millimes: counted,
    p_actor_id: actorId,
  });
  assert(!closeErr, `close_cash_session failed: ${closeErr?.message}`);
  assert.equal(closeRes.difference_millimes, 0, "Difference must be 0 when counted equals expected");
  assert.equal(closeRes.status, "closed", "Session status must be closed");
  console.log("  ✓ 7. Z-Report arithmetic matches and session closed with zero difference");

  // -------------------------------------------------------------
  // Cleanup Test Data
  // -------------------------------------------------------------
  console.log("\nTeardown: cleaning test data...");
  await admin.from("registers").delete().eq("id", reg.id);
  console.log("Results: 7/7 tests passed.\n");
}

runTests().catch((err) => {
  console.error("Test Suite Failed:", err);
  process.exit(1);
});
