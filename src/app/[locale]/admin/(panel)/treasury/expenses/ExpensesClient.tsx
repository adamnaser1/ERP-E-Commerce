"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type Expense,
  type ExpenseCategory,
  type MoneyAccount,
  type RecurringExpense,
  type RecurringFrequency,
} from "@/lib/erp/treasury-types";
import {
  createExpenseAction,
  createRecurringExpenseAction,
} from "../actions";

interface Props {
  expenses: Expense[];
  categories: ExpenseCategory[];
  accounts: MoneyAccount[];
  recurringExpenses: RecurringExpense[];
  currentUser: { id: string; role: string };
}

export function ExpensesClient({
  expenses: initialExpenses,
  categories,
  accounts,
  recurringExpenses: initialRecurring,
  currentUser: _currentUser,
}: Props) {
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [recurring] = useState<RecurringExpense[]>(initialRecurring);
  const [activeTab, setActiveTab] = useState<"expenses" | "recurring">("expenses");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // New Expense Modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [moneyAccountId, setMoneyAccountId] = useState(accounts[0]?.id || "");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split("T")[0]);
  const [totalTnd, setTotalTnd] = useState("");
  const [vatRate, setVatRate] = useState<number>(0.19);
  const [description, setDescription] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [expenseBusy, setExpenseBusy] = useState(false);

  // New Recurring Modal
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [recCategory, setRecCategory] = useState(categories[0]?.id || "");
  const [recAccount, setRecAccount] = useState(accounts[0]?.id || "");
  const [recLabel, setRecLabel] = useState("");
  const [recAmountTnd, setRecAmountTnd] = useState("");
  const [recVatRate, setRecVatRate] = useState(0.19);
  const [recFreq, setRecFreq] = useState<RecurringFrequency>("monthly");
  const [recNextDue, setRecNextDue] = useState(new Date().toISOString().split("T")[0]);
  const [recBusy, setRecBusy] = useState(false);

  // Live calculations for new expense
  const parsedTtc = Math.round(parseFloat(totalTnd || "0") * 1000);
  const calculatedHt = parsedTtc > 0 ? Math.round(parsedTtc / (1 + vatRate)) : 0;
  const calculatedVat = parsedTtc - calculatedHt;

  const filteredExpenses = expenses.filter(
    (e) => selectedCategory === "all" || e.categoryId === selectedCategory
  );

  const totalExpensesTtc = filteredExpenses.reduce((sum, e) => sum + e.totalTtcMillimes, 0);
  const totalVatDeductible = filteredExpenses.reduce((sum, e) => sum + e.vatAmountMillimes, 0);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedTtc <= 0) {
      alert("Veuillez saisir un montant valide");
      return;
    }
    if (!description.trim()) {
      alert("Veuillez indiquer un libellé ou motif de dépense");
      return;
    }

    setExpenseBusy(true);
    try {
      const res = await createExpenseAction({
        categoryId,
        moneyAccountId: moneyAccountId || undefined,
        expenseDate,
        totalTtcMillimes: parsedTtc,
        vatRate,
        description: description.trim(),
        receiptUrl: receiptUrl.trim() || undefined,
        status: "paid",
      });

      if (res.ok) {
        const cat = categories.find((c) => c.id === categoryId);
        const acc = accounts.find((a) => a.id === moneyAccountId);
        const newExp: Expense = {
          id: res.expenseId,
          tenantId: "",
          categoryId,
          moneyAccountId: moneyAccountId || null,
          supplierId: null,
          expenseNumber: res.expenseNumber,
          expenseDate,
          totalTtcMillimes: parsedTtc,
          vatRate,
          vatAmountMillimes: calculatedVat,
          netHtMillimes: calculatedHt,
          description: description.trim(),
          receiptUrl: receiptUrl.trim() || null,
          status: "paid",
          createdBy: null,
          createdAt: new Date().toISOString(),
          categoryName: cat?.name,
          moneyAccountName: acc?.name,
        };

        setExpenses([newExp, ...expenses]);
        setShowExpenseModal(false);
        setTotalTnd("");
        setDescription("");
        setReceiptUrl("");
      } else {
        alert(res.error || "Erreur de création de la dépense");
      }
    } finally {
      setExpenseBusy(false);
    }
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(parseFloat(recAmountTnd || "0") * 1000);
    if (amount <= 0 || !recLabel.trim()) {
      alert("Veuillez compléter tous les champs requis");
      return;
    }

    setRecBusy(true);
    try {
      const res = await createRecurringExpenseAction({
        categoryId: recCategory,
        moneyAccountId: recAccount || undefined,
        label: recLabel.trim(),
        amountMillimes: amount,
        vatRate: recVatRate,
        frequency: recFreq,
        nextDueDate: recNextDue,
      });

      if (!res.ok) {
        alert(res.error || "Erreur de création de la charge récurrente");
      } else {
        window.location.reload();
      }
    } finally {
      setRecBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <Link href="/admin/treasury" className="hover:text-slate-800">Trésorerie</Link>
            <span>/</span>
            <span className="text-slate-900">Dépenses & Charges</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mt-1">Dépenses & Factures de Frais</h1>
          <p className="mt-1 text-sm text-slate-500">
            Saisie des charges d'exploitation, loyers, électricité, emballages et suivi de la TVA déductible.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
          >
            <span>+</span> Enregistrer une Dépense
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-4 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("expenses")}
          className={`pb-3 text-sm font-bold border-b-2 transition ${
            activeTab === "expenses"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-400 hover:text-slate-700"
          }`}
        >
          Dépenses Ponctuelles ({expenses.length})
        </button>
        <button
          onClick={() => setActiveTab("recurring")}
          className={`pb-3 text-sm font-bold border-b-2 transition ${
            activeTab === "recurring"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-400 hover:text-slate-700"
          }`}
        >
          Charges Récurrentes ({recurring.length})
        </button>
      </div>

      {activeTab === "expenses" ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs uppercase font-medium text-slate-400">Total Dépenses TTC</span>
              <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
                {formatMillimes(totalExpensesTtc)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs uppercase font-medium text-slate-400">TVA Déductible</span>
              <div className="text-2xl font-extrabold text-blue-600 font-mono mt-1">
                {formatMillimes(totalVatDeductible)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs uppercase font-medium text-slate-400">Nombre de Factures</span>
              <div className="text-2xl font-extrabold text-slate-700 font-mono mt-1">
                {filteredExpenses.length}
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              Toutes les catégories
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === c.id
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 font-medium">
                  <tr>
                    <th className="px-6 py-3">Réf</th>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3">Catégorie</th>
                    <th className="px-6 py-3">Description</th>
                    <th className="px-6 py-3">Compte Payeur</th>
                    <th className="px-6 py-3 text-right">Montant HT</th>
                    <th className="px-6 py-3 text-right">TVA</th>
                    <th className="px-6 py-3 text-right">Total TTC</th>
                    <th className="px-6 py-3 text-center">Justificatif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                        Aucune dépense enregistrée dans cette sélection.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 font-mono text-xs font-bold text-slate-900">{exp.expenseNumber}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{exp.expenseDate}</td>
                        <td className="px-6 py-3">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {exp.categoryName || "Général"}
                          </span>
                        </td>
                        <td className="px-6 py-3 font-medium text-slate-800 max-w-xs truncate">{exp.description}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{exp.moneyAccountName || "Non assigné"}</td>
                        <td className="px-6 py-3 text-right font-mono text-xs text-slate-600">{formatMillimes(exp.netHtMillimes)}</td>
                        <td className="px-6 py-3 text-right font-mono text-xs text-blue-600">
                          {formatMillimes(exp.vatAmountMillimes)} ({(exp.vatRate * 100).toFixed(0)}%)
                        </td>
                        <td className="px-6 py-3 text-right font-mono font-bold text-sm text-slate-900">
                          {formatMillimes(exp.totalTtcMillimes)}
                        </td>
                        <td className="px-6 py-3 text-center">
                          {exp.receiptUrl ? (
                            <a
                              href={exp.receiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-blue-600 hover:underline"
                            >
                              Voir 📄
                            </a>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Recurring Expenses Tab */
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-500">
              Charges automatiques planifiées (loyers, abonnements, assurance, électricité).
            </p>
            <button
              onClick={() => setShowRecurringModal(true)}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              + Nouvelle Charge Récurrente
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 font-medium">
                <tr>
                  <th className="px-6 py-3">Libellé</th>
                  <th className="px-6 py-3">Catégorie</th>
                  <th className="px-6 py-3">Fréquence</th>
                  <th className="px-6 py-3">Prochaine Échéance</th>
                  <th className="px-6 py-3">Compte Assigné</th>
                  <th className="px-6 py-3 text-right">Montant (TND)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recurring.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                      Aucune charge récurrente programmée.
                    </td>
                  </tr>
                ) : (
                  recurring.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-semibold text-slate-900">{r.label}</td>
                      <td className="px-6 py-3 text-xs text-slate-600">{r.categoryName || "Général"}</td>
                      <td className="px-6 py-3 text-xs uppercase font-mono text-slate-500">{r.frequency}</td>
                      <td className="px-6 py-3 text-xs text-slate-700">{r.nextDueDate}</td>
                      <td className="px-6 py-3 text-xs text-slate-500">{r.moneyAccountName || "—"}</td>
                      <td className="px-6 py-3 text-right font-mono font-bold text-slate-900">
                        {formatMillimes(r.amountMillimes)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">Enregistrer une Nouvelle Dépense</h3>
            <p className="mt-1 text-xs text-slate-500">
              Saisie comptable avec calcul automatique du montant HT et de la TVA déductible.
            </p>

            <form onSubmit={handleCreateExpense} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Catégorie</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Compte Débité</label>
                  <select
                    value={moneyAccountId}
                    onChange={(e) => setMoneyAccountId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                  >
                    <option value="">(Aucun mouvement immédiat)</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>{acc.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                  />
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Montant TTC (TND)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    placeholder="ex: 150.000"
                    value={totalTnd}
                    onChange={(e) => setTotalTnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-sm font-mono"
                  />
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Taux TVA</label>
                  <select
                    value={vatRate}
                    onChange={(e) => setVatRate(parseFloat(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                  >
                    <option value={0.19}>19% (Standard)</option>
                    <option value={0.13}>13% (Énergie/Gaz)</option>
                    <option value={0.07}>7% (Transport/IT)</option>
                    <option value={0.0}>0% (Exonéré/Frais)</option>
                  </select>
                </div>
              </div>

              {/* Live HT & VAT Breakdown pill */}
              {parsedTtc > 0 && (
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 text-xs flex justify-between font-mono">
                  <span>Montant HT : <strong>{formatMillimes(calculatedHt)}</strong></span>
                  <span>TVA ({(vatRate * 100).toFixed(0)}%) : <strong className="text-blue-600">{formatMillimes(calculatedVat)}</strong></span>
                  <span>Total TTC : <strong className="text-slate-900">{formatMillimes(parsedTtc)}</strong></span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Libellé / Fournisseur / Motif</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Facture électricité STEG, Achat cartons emballage"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lien / URL du Reçu ou Facture (Optionnel)</label>
                <input
                  type="url"
                  placeholder="https://... ou chemin de pièce jointe"
                  value={receiptUrl}
                  onChange={(e) => setReceiptUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2 text-sm"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={expenseBusy}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  {expenseBusy ? "Enregistrement..." : "Valider la Dépense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Recurring Modal */}
      {showRecurringModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">Programmer une Charge Récurrente</h3>
            <p className="mt-1 text-xs text-slate-500">Pour le suivi périodique des loyers, forfaits et assurances.</p>

            <form onSubmit={handleCreateRecurring} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Libellé</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Loyer Magasin Rue de Marseille"
                  value={recLabel}
                  onChange={(e) => setRecLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Catégorie</label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fréquence</label>
                  <select
                    value={recFreq}
                    onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                  >
                    <option value="monthly">Mensuel</option>
                    <option value="quarterly">Trimestriel</option>
                    <option value="yearly">Annuel</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Montant TTC (TND)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    placeholder="1200.000"
                    value={recAmountTnd}
                    onChange={(e) => setRecAmountTnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Prochaine Échéance</label>
                  <input
                    type="date"
                    required
                    value={recNextDue}
                    onChange={(e) => setRecNextDue(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRecurringModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={recBusy}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  {recBusy ? "Création..." : "Programmer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
