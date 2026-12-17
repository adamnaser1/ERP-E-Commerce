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
console.log("ERP Milestone E4: Expenses & Treasury (المصاريف والخزينة)");
console.log("=======================================================");

const TENANT_ID = "190d545e-3050-4d43-aa65-c6c7b9546919"; // Fashion Era demo tenant
let testBankAccId = null;
let testCashAccId = null;
let testExpenseCatId = null;
let testExpenseId = null;
let testSettlementId = null;

async function runTests() {
  try {
    // -----------------------------------------------------------------
    // 1. Setup Test Accounts & Categories
    // -----------------------------------------------------------------
    console.log("\n  Testing 1. Money Accounts setup & opening balance...");

    const { data: bankAcc, error: bankErr } = await admin
      .from("money_accounts")
      .insert({
        tenant_id: TENANT_ID,
        name: `Test Bank BIAT ${Date.now()}`,
        type: "bank",
        opening_balance_millimes: 1000000, // 1000 DT
        current_balance_millimes: 1000000,
        bank_name: "BIAT",
        rib: "08000000123456789012",
      })
      .select("id, current_balance_millimes")
      .single();

    assert.ok(!bankErr, `Failed to create bank account: ${bankErr?.message}`);
    testBankAccId = bankAcc.id;
    assert.equal(Number(bankAcc.current_balance_millimes), 1000000);

    const { data: cashAcc, error: cashErr } = await admin
      .from("money_accounts")
      .insert({
        tenant_id: TENANT_ID,
        name: `Test Caisse Menue ${Date.now()}`,
        type: "cash",
        opening_balance_millimes: 200000, // 200 DT
        current_balance_millimes: 200000,
      })
      .select("id, current_balance_millimes")
      .single();

    assert.ok(!cashErr, `Failed to create cash account: ${cashErr?.message}`);
    testCashAccId = cashAcc.id;
    assert.equal(Number(cashAcc.current_balance_millimes), 200000);

    console.log("  ✓ 1. Money accounts created with accurate opening balances");

    // -----------------------------------------------------------------
    // 2. Append-Only Rule on money_movements
    // -----------------------------------------------------------------
    console.log("\n  Testing 2. Append-Only constraint on money_movements...");

    // Record movement via single writer
    const { data: movId, error: movErr } = await admin.rpc("record_money_movement", {
      p_tenant_id: TENANT_ID,
      p_account_id: testBankAccId,
      p_amount_millimes: 50000, // +50 DT
      p_type: "deposit",
      p_notes: "Apport de test",
    });

    assert.ok(!movErr, `Failed to record movement: ${movErr?.message}`);
    assert.ok(movId);

    // Verify balance was updated
    const { data: updatedBank } = await admin
      .from("money_accounts")
      .select("current_balance_millimes")
      .eq("id", testBankAccId)
      .single();

    assert.equal(Number(updatedBank.current_balance_millimes), 1050000); // 1000 DT + 50 DT

    // Attempt direct UPDATE on money_movements (MUST FAIL via trigger)
    const { error: updateErr } = await admin
      .from("money_movements")
      .update({ amount_millimes: 999999 })
      .eq("id", movId);

    assert.ok(updateErr, "Expected update on money_movements to fail");
    assert.match(updateErr.message, /append-only/i);

    // Attempt direct DELETE on money_movements (MUST FAIL via trigger)
    const { error: deleteErr } = await admin
      .from("money_movements")
      .delete()
      .eq("id", movId);

    assert.ok(deleteErr, "Expected delete on money_movements to fail");
    assert.match(deleteErr.message, /append-only/i);

    console.log("  ✓ 2. Append-only enforcement verified: direct UPDATE and DELETE are strictly blocked");

    // -----------------------------------------------------------------
    // 3. Atomic Account-to-Account Transfer
    // -----------------------------------------------------------------
    console.log("\n  Testing 3. Atomic internal transfer between accounts...");

    // Transfer 150 DT (150,000 millimes) from Bank (1050 DT) to Cash (200 DT)
    const { data: transferRes, error: transferErr } = await admin.rpc("transfer_money", {
      p_tenant_id: TENANT_ID,
      p_from_account_id: testBankAccId,
      p_to_account_id: testCashAccId,
      p_amount_millimes: 150000,
      p_notes: "Alimentation caisse menue monnaie",
    });

    assert.ok(!transferErr, `Transfer failed: ${transferErr?.message}`);
    assert.ok(transferRes.transfer_id);

    // Check updated balances
    const { data: bankAfterTransfer } = await admin
      .from("money_accounts")
      .select("current_balance_millimes")
      .eq("id", testBankAccId)
      .single();

    const { data: cashAfterTransfer } = await admin
      .from("money_accounts")
      .select("current_balance_millimes")
      .eq("id", testCashAccId)
      .single();

    assert.equal(Number(bankAfterTransfer.current_balance_millimes), 900000); // 1050 - 150 = 900 DT
    assert.equal(Number(cashAfterTransfer.current_balance_millimes), 350000); // 200 + 150 = 350 DT

    console.log("  ✓ 3. Atomic transfer completed: Bank debited (-150 DT), Cash credited (+150 DT)");

    // -----------------------------------------------------------------
    // 4. Expense Creation with TVA & Movement
    // -----------------------------------------------------------------
    console.log("\n  Testing 4. Operating expense registration with TVA breakdown...");

    const { data: expCat, error: expCatErr } = await admin
      .from("expense_categories")
      .insert({
        tenant_id: TENANT_ID,
        name: `Fournitures Test ${Date.now()}`,
        code: "TEST_FOURN",
      })
      .select("id")
      .single();

    assert.ok(!expCatErr, `Failed to create category: ${expCatErr?.message}`);
    testExpenseCatId = expCat.id;

    // Expense: 119.000 DT TTC at 19% TVA => 100.000 DT HT, 19.000 DT TVA
    const { data: expRes, error: expErr } = await admin.rpc("create_expense", {
      p_tenant_id: TENANT_ID,
      p_category_id: testExpenseCatId,
      p_money_account_id: testCashAccId,
      p_total_ttc_millimes: 119000,
      p_vat_rate: 0.19,
      p_description: "Achat cartouches imprimante et papier ticket",
      p_status: "paid",
    });

    assert.ok(!expErr, `Failed to create expense: ${expErr?.message}`);
    testExpenseId = expRes.expense_id;
    assert.equal(Number(expRes.net_ht_millimes), 100000);
    assert.equal(Number(expRes.vat_amount_millimes), 19000);
    assert.ok(expRes.expense_number.startsWith("DEP-"));

    // Verify cash balance was reduced by 119.000 DT
    const { data: cashAfterExpense } = await admin
      .from("money_accounts")
      .select("current_balance_millimes")
      .eq("id", testCashAccId)
      .single();

    assert.equal(Number(cashAfterExpense.current_balance_millimes), 231000); // 350 - 119 = 231 DT

    console.log("  ✓ 4. Expense recorded: 100 DT HT, 19 DT TVA, Cash balance debited to 231 DT");

    // -----------------------------------------------------------------
    // 5. Courier Settlement (Contre-Remboursement / COD)
    // -----------------------------------------------------------------
    console.log("\n  Testing 5. Courier COD settlement with fee deduction...");

    // Courier delivered 500 DT gross, takes 35 DT delivery fee => 465 DT net remitted to Bank
    const { data: settleRes, error: settleErr } = await admin.rpc("settle_courier_batch", {
      p_tenant_id: TENANT_ID,
      p_courier_name: "Aramex Tunisie",
      p_settlement_ref: `BOR-TEST-${Date.now()}`,
      p_gross_collected_millimes: 500000,
      p_delivery_fees_millimes: 35000,
      p_money_account_id: testBankAccId,
      p_notes: "Virement hebdomadaire colis livrés Grand Tunis",
    });

    assert.ok(!settleErr, `Courier settlement failed: ${settleErr?.message}`);
    testSettlementId = settleRes.settlement_id;
    assert.equal(Number(settleRes.net_remitted_millimes), 465000); // 500 - 35 = 465 DT
    assert.ok(settleRes.settlement_number.startsWith("SET-"));

    // Verify Bank balance received the net 465 DT
    const { data: bankAfterSettlement } = await admin
      .from("money_accounts")
      .select("current_balance_millimes")
      .eq("id", testBankAccId)
      .single();

    assert.equal(Number(bankAfterSettlement.current_balance_millimes), 1365000); // 900 + 465 = 1365 DT

    console.log("  ✓ 5. Courier COD settled: 500 DT gross - 35 DT fee = +465 DT net credited to Bank");

    // -----------------------------------------------------------------
    // 6. Audit & Reconcile Money Function (reconcile_money)
    // -----------------------------------------------------------------
    console.log("\n  Testing 6. Reconcile money accounts integrity...");

    const { data: reconList, error: reconErr } = await admin.rpc("reconcile_money", {
      p_tenant_id: TENANT_ID,
    });

    assert.ok(!reconErr, `Reconciliation failed: ${reconErr?.message}`);

    const bankRecon = reconList.find((r) => r.account_id === testBankAccId);
    const cashRecon = reconList.find((r) => r.account_id === testCashAccId);

    assert.ok(bankRecon, "Bank account reconciliation not found");
    assert.ok(cashRecon, "Cash account reconciliation not found");

    assert.equal(Number(bankRecon.difference), 0, "Bank account has discrepancy");
    assert.equal(Boolean(bankRecon.reconciled), true);
    assert.equal(Number(bankRecon.actual_balance), 1365000);

    assert.equal(Number(cashRecon.difference), 0, "Cash account has discrepancy");
    assert.equal(Boolean(cashRecon.reconciled), true);
    assert.equal(Number(cashRecon.actual_balance), 231000);

    console.log("  ✓ 6. Reconcile verified: Opening + Sum(Movements) == Actual Balance (0 discrepancy)");

    // -----------------------------------------------------------------
    // 7. Simplified P&L Reporting (get_treasury_pnl)
    // -----------------------------------------------------------------
    console.log("\n  Testing 7. Simplified Profit & Loss (P&L) calculation...");

    const { data: pnlRes, error: pnlErr } = await admin.rpc("get_treasury_pnl", {
      p_tenant_id: TENANT_ID,
      p_start_date: new Date(Date.now() - 30 * 86400000).toISOString(),
      p_end_date: new Date().toISOString(),
    });

    assert.ok(!pnlErr, `get_treasury_pnl failed: ${pnlErr?.message}`);
    assert.ok(pnlRes);
    assert.equal(typeof pnlRes.gross_profit_millimes, "number");
    assert.equal(typeof pnlRes.expenses_ht_millimes, "number");
    assert.equal(typeof pnlRes.net_income_millimes, "number");
    // Verify Net Income formula: Gross Profit - Expenses HT
    assert.equal(
      pnlRes.net_income_millimes,
      pnlRes.gross_profit_millimes - pnlRes.expenses_ht_millimes
    );

    console.log(`  ✓ 7. P&L formula verified: Net Income = Gross Profit (${pnlRes.gross_profit_millimes}) - Expenses HT (${pnlRes.expenses_ht_millimes})`);

    // -----------------------------------------------------------------
    // Teardown / Cleanup
    // -----------------------------------------------------------------
    console.log("\nTeardown: Cleaning test fixtures...");
    if (testSettlementId) {
      await admin.from("courier_settlements").delete().eq("id", testSettlementId);
    }
    if (testExpenseId) {
      await admin.from("expenses").delete().eq("id", testExpenseId);
    }
    if (testExpenseCatId) {
      await admin.from("expense_categories").delete().eq("id", testExpenseCatId);
    }

    console.log("\nResults: 7/7 tests passed.");
  } catch (err) {
    console.error("Test failed:", err);
    process.exit(1);
  }
}

runTests();
