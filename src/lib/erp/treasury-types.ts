export type MoneyAccountType = 'cash' | 'safe' | 'bank' | 'wallet' | 'cheque_pending';

export type MoneyMovementType =
  | 'pos_sale'
  | 'customer_credit_payment'
  | 'supplier_payment'
  | 'expense'
  | 'transfer_in'
  | 'transfer_out'
  | 'courier_settlement'
  | 'deposit'
  | 'withdrawal'
  | 'owner_contribution'
  | 'owner_drawing'
  | 'adjustment';

export type ExpenseStatus = 'draft' | 'paid' | 'cancelled';
export type RecurringFrequency = 'monthly' | 'quarterly' | 'yearly';

export interface MoneyAccount {
  id: string;
  tenantId: string;
  name: string;
  type: MoneyAccountType;
  currency: string;
  openingBalanceMillimes: number;
  currentBalanceMillimes: number;
  isActive: boolean;
  bankName: string | null;
  rib: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategory {
  id: string;
  tenantId: string;
  name: string;
  code: string | null;
  isTaxDeductible: boolean;
  createdAt: string;
}

export interface Expense {
  id: string;
  tenantId: string;
  categoryId: string;
  moneyAccountId: string | null;
  supplierId: string | null;
  expenseNumber: string;
  expenseDate: string;
  totalTtcMillimes: number;
  vatRate: number;
  vatAmountMillimes: number;
  netHtMillimes: number;
  description: string;
  receiptUrl: string | null;
  status: ExpenseStatus;
  createdBy: string | null;
  createdAt: string;
  categoryName?: string;
  moneyAccountName?: string;
  supplierName?: string;
}

export interface RecurringExpense {
  id: string;
  tenantId: string;
  categoryId: string;
  moneyAccountId: string | null;
  label: string;
  amountMillimes: number;
  vatRate: number;
  frequency: RecurringFrequency;
  nextDueDate: string;
  isActive: boolean;
  createdAt: string;
  categoryName?: string;
  moneyAccountName?: string;
}

export interface CourierSettlement {
  id: string;
  tenantId: string;
  settlementNumber: string;
  courierName: string;
  settlementRef: string;
  grossCollectedMillimes: number;
  deliveryFeesMillimes: number;
  netRemittedMillimes: number;
  moneyAccountId: string;
  orderIds: string[];
  notes: string | null;
  settledAt: string;
  createdBy: string | null;
  createdAt: string;
  moneyAccountName?: string;
}

export interface MoneyMovement {
  id: string;
  tenantId: string;
  moneyAccountId: string;
  amountMillimes: number;
  type: MoneyMovementType;
  referenceEntity: string | null;
  referenceId: string | null;
  notes: string | null;
  actorId: string | null;
  createdAt: string;
  moneyAccountName?: string;
}

export interface ReconciliationResult {
  accountId: string;
  accountName: string;
  accountType: string;
  openingBalance: number;
  movementsSum: number;
  expectedBalance: number;
  actualBalance: number;
  difference: number;
  reconciled: boolean;
}

export interface TreasuryPnl {
  periodStart: string;
  periodEnd: string;
  revenueHtMillimes: number;
  cogsMillimes: number;
  grossProfitMillimes: number;
  expensesHtMillimes: number;
  expensesVatMillimes: number;
  expensesTtcMillimes: number;
  netIncomeMillimes: number;
  marginRate: number;
}

