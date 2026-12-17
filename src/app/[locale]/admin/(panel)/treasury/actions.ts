"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import {
  createMoneyAccount,
  transferMoney,
  createExpense,
  settleCourierBatch,
  createRecurringExpense,
  reconcileMoney,
  type MoneyAccountType,
  type RecurringFrequency,
  type ExpenseStatus,
} from "@/lib/erp/treasury";

export async function createAccountAction(input: {
  name: string;
  type: MoneyAccountType;
  openingBalanceMillimes?: number;
  bankName?: string;
  rib?: string;
  notes?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  try {
    const id = await createMoneyAccount(tenant.id, input);

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "treasury.account.create",
      entity: "money_account",
      entityId: id,
      diff: input,
    });

    revalidatePath("/admin/treasury");
    return { ok: true as const, id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la création du compte";
    return { ok: false as const, error: msg };
  }
}

export async function transferMoneyAction(input: {
  fromAccountId: string;
  toAccountId: string;
  amountMillimes: number;
  notes?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  try {
    const res = await transferMoney(tenant.id, {
      ...input,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "treasury.transfer.execute",
      entity: "money_transfer",
      entityId: res.transferId,
      diff: input,
    });

    revalidatePath("/admin/treasury");
    return { ok: true as const, ...res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors du virement interne";
    return { ok: false as const, error: msg };
  }
}

export async function createExpenseAction(input: {
  categoryId: string;
  moneyAccountId?: string;
  supplierId?: string;
  expenseDate?: string;
  totalTtcMillimes: number;
  vatRate?: number;
  description: string;
  receiptUrl?: string;
  status?: ExpenseStatus;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  try {
    const res = await createExpense(tenant.id, {
      ...input,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "treasury.expense.create",
      entity: "expense",
      entityId: res.expenseId,
      diff: { ...input, expenseNumber: res.expenseNumber },
    });

    revalidatePath("/admin/treasury");
    revalidatePath("/admin/treasury/expenses");
    revalidatePath("/admin/treasury/pnl");
    return { ok: true as const, ...res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la dépense";
    return { ok: false as const, error: msg };
  }
}

export async function settleCourierBatchAction(input: {
  courierName: string;
  settlementRef: string;
  grossCollectedMillimes: number;
  deliveryFeesMillimes: number;
  moneyAccountId: string;
  orderIds?: string[];
  notes?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  try {
    const res = await settleCourierBatch(tenant.id, {
      ...input,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "treasury.courier.settle",
      entity: "courier_settlement",
      entityId: res.settlementId,
      diff: input,
    });

    revalidatePath("/admin/treasury");
    revalidatePath("/admin/treasury/couriers");
    return { ok: true as const, ...res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de l'enregistrement du bordereau livreur";
    return { ok: false as const, error: msg };
  }
}

export async function createRecurringExpenseAction(input: {
  categoryId: string;
  moneyAccountId?: string;
  label: string;
  amountMillimes: number;
  vatRate?: number;
  frequency: RecurringFrequency;
  nextDueDate: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  try {
    const id = await createRecurringExpense(tenant.id, input);

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "treasury.recurring_expense.create",
      entity: "recurring_expense",
      entityId: id,
      diff: input,
    });

    revalidatePath("/admin/treasury");
    revalidatePath("/admin/treasury/expenses");
    return { ok: true as const, id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la création de la charge récurrente";
    return { ok: false as const, error: msg };
  }
}

export async function reconcileMoneyAction() {
  const { tenant } = await requireAdmin(["owner", "admin", "accountant"]);
  try {
    const results = await reconcileMoney(tenant.id);
    revalidatePath("/admin/treasury");
    return { ok: true as const, results };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la réconciliation";
    return { ok: false as const, error: msg };
  }
}
