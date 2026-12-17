"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type MoneyAccount,
  type MoneyMovement,
  type MoneyAccountType,
  type ReconciliationResult,
} from "@/lib/erp/treasury-types";
import {
  createAccountAction,
  transferMoneyAction,
  reconcileMoneyAction,
} from "./actions";

interface Props {
  accounts: MoneyAccount[];
  recentMovements: MoneyMovement[];
  pendingCod: { count: number; totalMillimes: number };
  currentUser: { id: string; role: string };
}

const ACCOUNT_TYPE_LABELS: Record<MoneyAccountType, { label: string; icon: string; badge: string }> = {
  cash: { label: "Caisse Espèces", icon: "💵", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  bank: { label: "Compte Bancaire", icon: "🏛️", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  safe: { label: "Coffre-fort", icon: "🔐", badge: "bg-slate-100 text-slate-700 border-slate-300" },
  wallet: { label: "Portefeuille Virtuel", icon: "📱", badge: "bg-purple-50 text-purple-700 border-purple-200" },
  cheque_pending: { label: "Chèques à l'Encaissement", icon: "🧾", badge: "bg-amber-50 text-amber-700 border-amber-200" },
};

export function TreasuryClient({ accounts: initialAccounts, recentMovements: initialMovements, pendingCod, currentUser }: Props) {
  const [accounts, setAccounts] = useState<MoneyAccount[]>(initialAccounts);
  const [movements] = useState<MoneyMovement[]>(initialMovements);

  // Transfer Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [fromAccount, setFromAccount] = useState<string>(accounts[0]?.id || "");
  const [toAccount, setToAccount] = useState<string>(accounts[1]?.id || "");
  const [transferAmountTnd, setTransferAmountTnd] = useState<string>("");
  const [transferNotes, setTransferNotes] = useState<string>("");
  const [transferBusy, setTransferBusy] = useState(false);

  // New Account Modal
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [newAccName, setNewAccName] = useState("");
  const [newAccType, setNewAccType] = useState<MoneyAccountType>("bank");
  const [newAccOpeningTnd, setNewAccOpeningTnd] = useState("0");
  const [newAccBank, setNewAccBank] = useState("");
  const [newAccRib, setNewAccRib] = useState("");
  const [newAccNotes, setNewAccNotes] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);

  // Reconciliation
  const [reconResults, setReconResults] = useState<ReconciliationResult[] | null>(null);
  const [reconBusy, setReconBusy] = useState(false);

  const canManage = currentUser.role === "owner" || currentUser.role === "admin";

  const totalLiquidAssets = accounts.reduce((sum, a) => sum + a.currentBalanceMillimes, 0);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(parseFloat(transferAmountTnd || "0") * 1000);
    if (isNaN(amount) || amount <= 0) {
      alert("Veuillez saisir un montant valide");
      return;
    }
    if (fromAccount === toAccount) {
      alert("Le compte émetteur et le compte récepteur doivent être différents");
      return;
    }

    setTransferBusy(true);
    try {
      const res = await transferMoneyAction({
        fromAccountId: fromAccount,
        toAccountId: toAccount,
        amountMillimes: amount,
        notes: transferNotes,
      });

      if (!res.ok) {
        alert(res.error || "Erreur de virement");
      } else {
        setAccounts((prev) =>
          prev.map((acc) => {
            if (acc.id === fromAccount) return { ...acc, currentBalanceMillimes: acc.currentBalanceMillimes - amount };
            if (acc.id === toAccount) return { ...acc, currentBalanceMillimes: acc.currentBalanceMillimes + amount };
            return acc;
          })
        );
        setShowTransferModal(false);
        setTransferAmountTnd("");
        setTransferNotes("");
      }
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) {
      alert("Le nom du compte est obligatoire");
      return;
    }
    const opening = Math.round(parseFloat(newAccOpeningTnd || "0") * 1000);

    setAccountBusy(true);
    try {
      const res = await createAccountAction({
        name: newAccName.trim(),
        type: newAccType,
        openingBalanceMillimes: isNaN(opening) ? 0 : opening,
        bankName: newAccBank.trim() || undefined,
        rib: newAccRib.trim() || undefined,
        notes: newAccNotes.trim() || undefined,
      });

      if (!res.ok) {
        alert(res.error || "Erreur de création de compte");
      } else {
        window.location.reload();
      }
    } finally {
      setAccountBusy(false);
    }
  };

  const handleReconcile = async () => {
    setReconBusy(true);
    try {
      const res = await reconcileMoneyAction();
      if (res.ok && res.results) {
        setReconResults(res.results);
      } else {
        alert(res.error || "Erreur lors de la réconciliation");
      }
    } finally {
      setReconBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Trésorerie & Liquidités</h1>
          <p className="mt-1 text-sm text-slate-500">
            Gestion des comptes financiers, caisses, coffres, bordereaux livreurs et flux de liquidités.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleReconcile}
            disabled={reconBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            {reconBusy ? "Audit..." : "Audit & Réconciliation"}
          </button>

          {canManage && (
            <>
              <button
                onClick={() => setShowTransferModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                <span>⇄</span> Virement Interne
              </button>

              <button
                onClick={() => setShowAccountModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500"
              >
                <span>+</span> Nouveau Compte
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Disponibilités Totales</span>
            <span className="rounded-xl bg-emerald-100 p-2 text-emerald-700 text-lg">💰</span>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900 font-mono">
            {formatMillimes(totalLiquidAssets)}
          </div>
          <p className="mt-1 text-xs text-slate-400">Somme des soldes en banque, caisse et coffre</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Créance Livreurs (COD)</span>
            <span className="rounded-xl bg-amber-100 p-2 text-amber-700 text-lg">🚚</span>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-amber-600 font-mono">
            {formatMillimes(pendingCod.totalMillimes)}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {pendingCod.count} colis livrés en attente de décharge transporteur
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Comptes Actifs</span>
            <span className="rounded-xl bg-blue-100 p-2 text-blue-700 text-lg">🏛️</span>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-blue-600 font-mono">
            {accounts.filter((a) => a.isActive).length} / {accounts.length}
          </div>
          <div className="mt-2 flex gap-2">
            <Link
              href="/admin/treasury/expenses"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Dépenses →
            </Link>
            <span className="text-slate-300">•</span>
            <Link
              href="/admin/treasury/couriers"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Livreurs COD →
            </Link>
            <span className="text-slate-300">•</span>
            <Link
              href="/admin/treasury/pnl"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Compte P&L →
            </Link>
          </div>
        </div>
      </div>

      {/* Reconciliation Modal / Banner if triggered */}
      {reconResults && (
        <div className="rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-900">Rapport de Réconciliation des Comptes</h3>
            <button
              onClick={() => setReconResults(null)}
              className="text-sm font-semibold text-slate-500 hover:text-slate-700"
            >
              Fermer
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Compte</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Solde Initial</th>
                  <th className="px-4 py-3 text-right">Mouvements</th>
                  <th className="px-4 py-3 text-right">Solde Attendu</th>
                  <th className="px-4 py-3 text-right">Solde Actuel</th>
                  <th className="px-4 py-3 text-right">Écart</th>
                  <th className="px-4 py-3 text-center">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconResults.map((r) => (
                  <tr key={r.accountId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.accountName}</td>
                    <td className="px-4 py-3 text-slate-500">{r.accountType}</td>
                    <td className="px-4 py-3 text-right font-mono">{formatMillimes(r.openingBalance)}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">{formatMillimes(r.movementsSum)}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">{formatMillimes(r.expectedBalance)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{formatMillimes(r.actualBalance)}</td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${r.difference === 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {formatMillimes(r.difference)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.reconciled ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Conforme (0 écart)
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                          Écart Détecté
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Accounts Grid */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 mb-4">Comptes de Trésorerie</h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const meta = ACCOUNT_TYPE_LABELS[acc.type] || { label: acc.type, icon: "💳", badge: "bg-slate-100" };
            return (
              <div
                key={acc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${meta.badge}`}>
                      <span>{meta.icon}</span> {meta.label}
                    </span>
                    <span className={`h-2.5 w-2.5 rounded-full ${acc.isActive ? "bg-emerald-500" : "bg-slate-300"}`} />
                  </div>

                  <h3 className="mt-4 text-lg font-bold text-slate-900">{acc.name}</h3>

                  {acc.bankName && (
                    <p className="text-xs text-slate-500 mt-1">
                      {acc.bankName} {acc.rib ? `• RIB: ${acc.rib}` : ""}
                    </p>
                  )}
                  {acc.notes && <p className="text-xs text-slate-400 mt-1 italic">{acc.notes}</p>}
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="text-xs uppercase tracking-wider text-slate-400">Solde Actuel</div>
                  <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
                    {formatMillimes(acc.currentBalanceMillimes)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Movements Feed */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Derniers Mouvements Financiers</h2>
            <p className="text-xs text-slate-500">Historique immuable de tous les encaissements, dépenses et transferts</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 font-medium">
              <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Compte</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Libellé / Notes</th>
                <th className="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    Aucun mouvement financier enregistré pour le moment.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const isPositive = m.amountMillimes > 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3 text-xs text-slate-500">
                        {new Date(m.createdAt).toLocaleDateString("fr-TN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-6 py-3 font-medium text-slate-800">{m.moneyAccountName || "Compte"}</td>
                      <td className="px-6 py-3 text-xs">
                        <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-slate-700">
                          {m.type}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-600 max-w-xs truncate">{m.notes || "—"}</td>
                      <td
                        className={`px-6 py-3 text-right font-mono font-bold text-sm ${
                          isPositive ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {isPositive ? `+${formatMillimes(m.amountMillimes)}` : formatMillimes(m.amountMillimes)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Internal Transfer Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">Virement Interne de Compte à Compte</h3>
            <p className="mt-1 text-xs text-slate-500">
              Transfert instantané et atomique sans déperdition entre deux comptes de votre trésorerie.
            </p>

            <form onSubmit={handleTransfer} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Compte Source (Débit)</label>
                <select
                  value={fromAccount}
                  onChange={(e) => setFromAccount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatMillimes(acc.currentBalanceMillimes)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Compte Destination (Crédit)</label>
                <select
                  value={toAccount}
                  onChange={(e) => setToAccount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatMillimes(acc.currentBalanceMillimes)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Montant du Virement (TND)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  placeholder="ex: 500.000"
                  value={transferAmountTnd}
                  onChange={(e) => setTransferAmountTnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motif / Justification</label>
                <input
                  type="text"
                  placeholder="ex: Dépôt espèces en banque"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={transferBusy}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  {transferBusy ? "Virement en cours..." : "Confirmer le Virement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">Nouveau Compte Financier</h3>
            <p className="mt-1 text-xs text-slate-500">Ajoutez un compte bancaire, une caisse physique ou un portefeuille.</p>

            <form onSubmit={handleCreateAccount} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nom du Compte</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Caisse Dépôt, Compte Attijari"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Type de Compte</label>
                <select
                  value={newAccType}
                  onChange={(e) => setNewAccType(e.target.value as MoneyAccountType)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                >
                  <option value="bank">Compte Bancaire</option>
                  <option value="cash">Caisse Espèces</option>
                  <option value="safe">Coffre-fort</option>
                  <option value="wallet">Portefeuille Virtuel (Flouci, D17)</option>
                  <option value="cheque_pending">Chèques à l'Encaissement</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Solde Initial (TND)</label>
                <input
                  type="number"
                  step="0.001"
                  value={newAccOpeningTnd}
                  onChange={(e) => setNewAccOpeningTnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                />
              </div>

              {newAccType === "bank" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nom de la Banque</label>
                    <input
                      type="text"
                      placeholder="ex: BIAT, Amen Bank, Attijari"
                      value={newAccBank}
                      onChange={(e) => setNewAccBank(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">RIB (20 chiffres)</label>
                    <input
                      type="text"
                      placeholder="ex: 08 000 0001234567890 12"
                      value={newAccRib}
                      onChange={(e) => setNewAccRib(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarques / Notes</label>
                <input
                  type="text"
                  placeholder="Usage spécifique du compte"
                  value={newAccNotes}
                  onChange={(e) => setNewAccNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={accountBusy}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
                >
                  {accountBusy ? "Création..." : "Créer le Compte"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

