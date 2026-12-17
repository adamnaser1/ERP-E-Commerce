import { requireAdmin } from "@/lib/admin/session";
import {
  listExpenses,
  listExpenseCategories,
  listMoneyAccounts,
  listRecurringExpenses,
} from "@/lib/erp/treasury";
import { ExpensesClient } from "./ExpensesClient";

export const metadata = {
  title: "Dépenses & Factures de Frais | Administration",
};

export default async function ExpensesPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "accountant", "staff"]);

  const [expenses, categories, accounts, recurring] = await Promise.all([
    listExpenses(tenant.id),
    listExpenseCategories(tenant.id),
    listMoneyAccounts(tenant.id),
    listRecurringExpenses(tenant.id),
  ]);

  return (
    <ExpensesClient
      expenses={expenses}
      categories={categories}
      accounts={accounts}
      recurringExpenses={recurring}
      currentUser={{ id: userId, role }}
    />
  );
}

