import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  type MoneyAccount,
  type ExpenseCategory,
  type Expense,
  type RecurringExpense,
  type CourierSettlement,
  type MoneyMovement,
  type ReconciliationResult,
  type TreasuryPnl,
  type MoneyAccountType,
  type RecurringFrequency,
  type ExpenseStatus,
} from "./treasury-types";

export * from "./treasury-types";

// ============================================================================
// MONEY ACCOUNTS
// ============================================================================

export async function listMoneyAccounts(tenantId: string): Promise<MoneyAccount[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("money_accounts")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Failed to list money accounts: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    type: row.type as MoneyAccountType,
    currency: row.currency,
    openingBalanceMillimes: Number(row.opening_balance_millimes),
    currentBalanceMillimes: Number(row.current_balance_millimes),
    isActive: row.is_active,
    bankName: row.bank_name,
    rib: row.rib,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function createMoneyAccount(
  tenantId: string,
  input: {
    name: string;
    type: MoneyAccountType;
    openingBalanceMillimes?: number;
    bankName?: string;
    rib?: string;
    notes?: string;
  }
): Promise<string> {
  const admin = createAdminClient();
  const opening = input.openingBalanceMillimes || 0;

  const { data, error } = await admin
    .from("money_accounts")
    .insert({
      tenant_id: tenantId,
      name: input.name,
      type: input.type,
      opening_balance_millimes: opening,
      current_balance_millimes: opening,
      bank_name: input.bankName || null,
      rib: input.rib || null,
      notes: input.notes || null,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to create money account: ${error.message}`);
  return data.id;
}

// ============================================================================
// EXPENSE CATEGORIES
// ============================================================================

export async function listExpenseCategories(tenantId: string): Promise<ExpenseCategory[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("expense_categories")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("name", { ascending: true });

  if (error) throw new Error(`Failed to list expense categories: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    code: row.code,
    isTaxDeductible: row.is_tax_deductible,
    createdAt: row.created_at,
  }));
}

export async function createExpenseCategory(
  tenantId: string,
  input: { name: string; code?: string; isTaxDeductible?: boolean }
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("expense_categories")
    .insert({
      tenant_id: tenantId,
      name: input.name,
      code: input.code || null,
      is_tax_deductible: input.isTaxDeductible !== false,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to create expense category: ${error.message}`);
  return data.id;
}

// ============================================================================
// EXPENSES
// ============================================================================

export async function listExpenses(
  tenantId: string,
  filters?: {
    categoryId?: string;
    moneyAccountId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<Expense[]> {
  const admin = createAdminClient();
  let query = admin
    .from("expenses")
    .select("*, expense_categories(name), money_accounts(name), suppliers(name)")
    .eq("tenant_id", tenantId)
    .order("expense_date", { ascending: false });

  if (filters?.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters?.moneyAccountId) query = query.eq("money_account_id", filters.moneyAccountId);
  if (filters?.status) query = query.eq("status", filters.status);
  if (filters?.startDate) query = query.gte("expense_date", filters.startDate);
  if (filters?.endDate) query = query.lte("expense_date", filters.endDate);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list expenses: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    categoryId: row.category_id,
    moneyAccountId: row.money_account_id,
    supplierId: row.supplier_id,
    expenseNumber: row.expense_number,
    expenseDate: row.expense_date,
    totalTtcMillimes: Number(row.total_ttc_millimes),
    vatRate: Number(row.vat_rate),
    vatAmountMillimes: Number(row.vat_amount_millimes),
    netHtMillimes: Number(row.net_ht_millimes),
    description: row.description,
    receiptUrl: row.receipt_url,
    status: row.status as ExpenseStatus,
    createdBy: row.created_by,
    createdAt: row.created_at,
    categoryName: row.expense_categories?.name || undefined,
    moneyAccountName: row.money_accounts?.name || undefined,
    supplierName: row.suppliers?.name || undefined,
  }));
}

export async function createExpense(
  tenantId: string,
  input: {
    categoryId: string;
    moneyAccountId?: string;
    supplierId?: string;
    expenseDate?: string;
    totalTtcMillimes: number;
    vatRate?: number;
    description: string;
    receiptUrl?: string;
    status?: ExpenseStatus;
    actorId?: string;
  }
): Promise<{ expenseId: string; expenseNumber: string; netHtMillimes: number; vatAmountMillimes: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("create_expense", {
    p_tenant_id: tenantId,
    p_category_id: input.categoryId,
    p_money_account_id: input.moneyAccountId || null,
    p_supplier_id: input.supplierId || null,
    p_expense_date: input.expenseDate || new Date().toISOString().split("T")[0],
    p_total_ttc_millimes: input.totalTtcMillimes,
    p_vat_rate: input.vatRate ?? 0.19,
    p_description: input.description,
    p_receipt_url: input.receiptUrl || null,
    p_status: input.status || "paid",
    p_actor_id: input.actorId || null,
  });

  if (error) throw new Error(`create_expense RPC failed: ${error.message}`);
  return {
    expenseId: data.expense_id,
    expenseNumber: data.expense_number,
    netHtMillimes: Number(data.net_ht_millimes),
    vatAmountMillimes: Number(data.vat_amount_millimes),
  };
}

// ============================================================================
// RECURRING EXPENSES
// ============================================================================

export async function listRecurringExpenses(tenantId: string): Promise<RecurringExpense[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("recurring_expenses")
    .select("*, expense_categories(name), money_accounts(name)")
    .eq("tenant_id", tenantId)
    .order("next_due_date", { ascending: true });

  if (error) throw new Error(`Failed to list recurring expenses: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    categoryId: row.category_id,
    moneyAccountId: row.money_account_id,
    label: row.label,
    amountMillimes: Number(row.amount_millimes),
    vatRate: Number(row.vat_rate),
    frequency: row.frequency as RecurringFrequency,
    nextDueDate: row.next_due_date,
    isActive: row.is_active,
    createdAt: row.created_at,
    categoryName: row.expense_categories?.name || undefined,
    moneyAccountName: row.money_accounts?.name || undefined,
  }));
}

export async function createRecurringExpense(
  tenantId: string,
  input: {
    categoryId: string;
    moneyAccountId?: string;
    label: string;
    amountMillimes: number;
    vatRate?: number;
    frequency: RecurringFrequency;
    nextDueDate: string;
  }
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("recurring_expenses")
    .insert({
      tenant_id: tenantId,
      category_id: input.categoryId,
      money_account_id: input.moneyAccountId || null,
      label: input.label,
      amount_millimes: input.amountMillimes,
      vat_rate: input.vatRate ?? 0.19,
      frequency: input.frequency,
      next_due_date: input.nextDueDate,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to create recurring expense: ${error.message}`);
  return data.id;
}

// ============================================================================
// COURIER SETTLEMENTS (Contre-Remboursement / COD)
// ============================================================================

export async function listCourierSettlements(tenantId: string): Promise<CourierSettlement[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("courier_settlements")
    .select("*, money_accounts(name)")
    .eq("tenant_id", tenantId)
    .order("settled_at", { ascending: false });

  if (error) throw new Error(`Failed to list courier settlements: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    settlementNumber: row.settlement_number,
    courierName: row.courier_name,
    settlementRef: row.settlement_ref,
    grossCollectedMillimes: Number(row.gross_collected_millimes),
    deliveryFeesMillimes: Number(row.delivery_fees_millimes),
    netRemittedMillimes: Number(row.net_remitted_millimes),
    moneyAccountId: row.money_account_id,
    orderIds: row.order_ids || [],
    notes: row.notes,
    settledAt: row.settled_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    moneyAccountName: row.money_accounts?.name || undefined,
  }));
}

export async function settleCourierBatch(
  tenantId: string,
  input: {
    courierName: string;
    settlementRef: string;
    grossCollectedMillimes: number;
    deliveryFeesMillimes: number;
    moneyAccountId: string;
    orderIds?: string[];
    notes?: string;
    actorId?: string;
  }
): Promise<{ settlementId: string; settlementNumber: string; netRemittedMillimes: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("settle_courier_batch", {
    p_tenant_id: tenantId,
    p_courier_name: input.courierName,
    p_settlement_ref: input.settlementRef,
    p_gross_collected_millimes: input.grossCollectedMillimes,
    p_delivery_fees_millimes: input.deliveryFeesMillimes,
    p_money_account_id: input.moneyAccountId,
    p_order_ids: input.orderIds || [],
    p_notes: input.notes || null,
    p_actor_id: input.actorId || null,
  });

  if (error) throw new Error(`settle_courier_batch RPC failed: ${error.message}`);
  return {
    settlementId: data.settlement_id,
    settlementNumber: data.settlement_number,
    netRemittedMillimes: Number(data.net_remitted_millimes),
  };
}

export async function getPendingCodBalance(tenantId: string): Promise<{ count: number; totalMillimes: number }> {
  const admin = createAdminClient();
  // Get all settlement order_ids
  const { data: settlements } = await admin
    .from("courier_settlements")
    .select("order_ids")
    .eq("tenant_id", tenantId);

  const settledOrderIds = new Set<string>();
  (settlements || []).forEach((s) => {
    (s.order_ids || []).forEach((id: string) => settledOrderIds.add(id));
  });

  // Get delivered orders with cod or pending payment
  const { data: orders } = await admin
    .from("orders")
    .select("id, total_millimes")
    .eq("tenant_id", tenantId)
    .in("status", ["delivered", "processing", "shipped"])
    .order("created_at", { ascending: false })
    .limit(100);

  const pending = (orders || []).filter((o) => !settledOrderIds.has(o.id));
  const total = pending.reduce((sum, o) => sum + Number(o.total_millimes), 0);

  return { count: pending.length, totalMillimes: total };
}

// ============================================================================
// TRANSFERS & RECONCILIATION
// ============================================================================

export async function transferMoney(
  tenantId: string,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amountMillimes: number;
    notes?: string;
    actorId?: string;
  }
): Promise<{ transferId: string; amountMillimes: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("transfer_money", {
    p_tenant_id: tenantId,
    p_from_account_id: input.fromAccountId,
    p_to_account_id: input.toAccountId,
    p_amount_millimes: input.amountMillimes,
    p_notes: input.notes || null,
    p_actor_id: input.actorId || null,
  });

  if (error) throw new Error(`transfer_money RPC failed: ${error.message}`);
  return {
    transferId: data.transfer_id,
    amountMillimes: Number(data.amount_millimes),
  };
}

export async function reconcileMoney(tenantId: string): Promise<ReconciliationResult[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reconcile_money", {
    p_tenant_id: tenantId,
  });

  if (error) throw new Error(`reconcile_money RPC failed: ${error.message}`);

  return (data || []).map((row: Record<string, unknown>) => ({
    accountId: String(row.account_id),
    accountName: String(row.account_name),
    accountType: String(row.account_type),
    openingBalance: Number(row.opening_balance),
    movementsSum: Number(row.movements_sum),
    expectedBalance: Number(row.expected_balance),
    actualBalance: Number(row.actual_balance),
    difference: Number(row.difference),
    reconciled: Boolean(row.reconciled),
  }));
}

export async function getTreasuryPnl(
  tenantId: string,
  startDate?: string,
  endDate?: string
): Promise<TreasuryPnl> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_treasury_pnl", {
    p_tenant_id: tenantId,
    p_start_date: startDate || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString(),
    p_end_date: endDate || new Date().toISOString(),
  });

  if (error) throw new Error(`get_treasury_pnl RPC failed: ${error.message}`);

  return {
    periodStart: data.period_start,
    periodEnd: data.period_end,
    revenueHtMillimes: Number(data.revenue_ht_millimes),
    cogsMillimes: Number(data.cogs_millimes),
    grossProfitMillimes: Number(data.gross_profit_millimes),
    expensesHtMillimes: Number(data.expenses_ht_millimes),
    expensesVatMillimes: Number(data.expenses_vat_millimes),
    expensesTtcMillimes: Number(data.expenses_ttc_millimes),
    netIncomeMillimes: Number(data.net_income_millimes),
    marginRate: Number(data.margin_rate),
  };
}

export async function listRecentMoneyMovements(
  tenantId: string,
  limit = 50
): Promise<MoneyMovement[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("money_movements")
    .select("*, money_accounts(name)")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to list money movements: ${error.message}`);

  return (data || []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    moneyAccountId: row.money_account_id,
    amountMillimes: Number(row.amount_millimes),
    type: row.type,
    referenceEntity: row.reference_entity,
    referenceId: row.reference_id,
    notes: row.notes,
    actorId: row.actor_id,
    createdAt: row.created_at,
    moneyAccountName: row.money_accounts?.name || undefined,
  }));
}

