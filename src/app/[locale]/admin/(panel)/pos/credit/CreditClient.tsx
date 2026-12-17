"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type CustomerCreditSummary,
  type CustomerLedgerEntry,
  type PaymentMethod,
} from "@/lib/erp/pos-types";
import {
  updateCreditLimitAction,
  receiveCreditPaymentAction,
} from "../actions";

interface Props {
  tenantId: string;
  initialCustomers: CustomerCreditSummary[];
  activeSessionId: string | null;
  currentUser: { id: string; role: string };
}

export function CreditClient({
  tenantId: _tenantId,
  initialCustomers,
  activeSessionId,
  currentUser,
}: Props) {
  const [customers, setCustomers] = useState(initialCustomers);
  const [search, setSearch] = useState("");

  // Payment Reception Modal
  const [payingCustomer, setPayingCustomer] = useState<CustomerCreditSummary | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cash");
  const [payRef, setPayRef] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  // Edit Credit Limit Modal
  const [editingLimitCustomer, setEditingLimitCustomer] = useState<CustomerCreditSummary | null>(null);
  const [newLimit, setNewLimit] = useState("");
  const [limitBusy, setLimitBusy] = useState(false);

  // History Drawer State
  const [historyCustomer, setHistoryCustomer] = useState<CustomerCreditSummary | null>(null);
  const [historyEntries, setHistoryEntries] = useState<CustomerLedgerEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const isOwnerOrAdmin = currentUser.role === "owner" || currentUser.role === "admin";
  const money = (m: number) => formatMillimes(m, "fr", "TND");

  const filteredCustomers = customers.filter((c) => {
    const q = search.toLowerCase().trim();
    return !q || c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q));
  });

  const totalOutstandingCredit = customers.reduce((sum, c) => sum + c.currentCreditBalanceMillimes, 0);

  // Submit Payment
  const handleReceivePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCustomer) return;
    const amount = Math.round(parseFloat(payAmount.replace(",", ".")) * 1000);
    if (isNaN(amount) || amount <= 0) {
      alert("Montant invalide");
      return;
    }

    setPayBusy(true);
    try {
      const res = await receiveCreditPaymentAction({
        customerId: payingCustomer.id,
        sessionId: activeSessionId || undefined,
        amountMillimes: amount,
        method: payMethod,
        reference: payRef || undefined,
      });

      if (!res.ok) throw new Error(res.error);

      // Update customer in local state
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === payingCustomer.id
            ? {
                ...c,
                currentCreditBalanceMillimes: res.payment!.newBalanceMillimes,
                availableCreditMillimes: Math.max(0, c.creditLimitMillimes - res.payment!.newBalanceMillimes),
              }
            : c
        )
      );

      alert(`Paiement de ${money(amount)} enregistré avec succès !`);
      setPayingCustomer(null);
      setPayAmount("");
      setPayRef("");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur de règlement");
    } finally {
      setPayBusy(false);
    }
  };

  // Submit Limit Update
  const handleUpdateLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLimitCustomer) return;
    const limit = Math.round(parseFloat(newLimit.replace(",", ".")) * 1000);
    if (isNaN(limit) || limit < 0) {
      alert("Plafond invalide");
      return;
    }

    setLimitBusy(true);
    try {
      const res = await updateCreditLimitAction(editingLimitCustomer.id, limit);
      if (!res.ok) throw new Error(res.error);

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === editingLimitCustomer.id
            ? {
                ...c,
                creditLimitMillimes: limit,
                availableCreditMillimes: Math.max(0, limit - c.currentCreditBalanceMillimes),
              }
            : c
        )
      );

      setEditingLimitCustomer(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur de mise à jour");
    } finally {
      setLimitBusy(false);
    }
  };

  // WhatsApp Reminder Link Generator
  const getWhatsAppReminderUrl = (customer: CustomerCreditSummary) => {
    const cleanPhone = customer.phone.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("216") ? cleanPhone : `216${cleanPhone}`;
    const text = `Bonjour ${customer.name},\nNous vous rappelons que votre solde de crédit auprès de notre boutique s'élève à ${money(
      customer.currentCreditBalanceMillimes
    )}.\nMerci de régulariser votre situation à votre convenance.\nCordialement.`;
    return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
  };

  // Fetch History Entries
  const handleViewHistory = async (customer: CustomerCreditSummary) => {
    setHistoryCustomer(customer);
    setHistoryLoading(true);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const client = createClient();
      const { data } = await client
        .from("customer_ledger_entries")
        .select("*")
        .eq("customer_id", customer.id)
        .order("created_at", { ascending: false });

      setHistoryEntries(
        (data ?? []).map((e: Record<string, unknown>) => ({
          id: e.id as string,
          customerId: e.customer_id as string,
          entryType: e.entry_type as "credit_sale" | "payment_received" | "adjustment" | "write_off",
          amountMillimes: Number(e.amount_millimes),
          balanceAfterMillimes: Number(e.balance_after_millimes),
          referenceType: e.reference_type as string | null,
          referenceId: e.reference_id as string | null,
          notes: e.notes as string | null,
          createdAt: e.created_at as string,
        }))
      );
    } catch {
      setHistoryEntries([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-slate-900">
            Carnet de Crédit Client (Ájel / آجل)
          </h1>
          <p className="text-xs text-slate-500">
            Suivi des créances clients, fixation des plafonds autorisés, encaissement des remboursements et rappels WhatsApp.
          </p>
        </div>

        <Link
          href="/admin/pos"
          className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-emerald-700 transition"
        >
          <span>Accéder au Terminal POS</span>
          <span>→</span>
        </Link>
      </div>

      {/* Overview Metric Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Total Créances Clients</span>
          <div className="mt-1 text-2xl font-black font-mono text-amber-950">
            {money(totalOutstandingCredit)}
          </div>
          <p className="text-[11px] text-amber-700 mt-0.5">Montant total dû par l&apos;ensemble des clients</p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Clients Débiteurs</span>
          <div className="mt-1 text-2xl font-black font-mono text-slate-900">
            {customers.filter((c) => c.currentCreditBalanceMillimes > 0).length}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">Comptes avec un solde impayé supérieur à 0 DT</p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut Caisse</span>
          <div className="mt-1 flex items-center gap-2">
            <span className={`inline-flex size-2 rounded-full ${activeSessionId ? "bg-emerald-500" : "bg-slate-400"}`} />
            <span className="text-sm font-bold text-slate-800">
              {activeSessionId ? "Session active pour encaissements" : "Aucune caisse ouverte"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">Les règlements en espèces alimenteront la session ouverte</p>
        </div>
      </div>

      {/* Directory Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="font-heading text-base font-bold text-slate-900">Comptes Clients & Encours</h3>
          <input
            type="text"
            placeholder="Rechercher par nom ou numéro de téléphone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-80 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:bg-white focus:outline-none focus:border-primary"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-3">Client</th>
                <th className="pb-3">Téléphone</th>
                <th className="pb-3 text-right">Plafond Autorisé</th>
                <th className="pb-3 text-right">Dette Actuelle</th>
                <th className="pb-3 text-right">Crédit Restant</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 transition">
                  <td className="py-3 font-semibold text-slate-900">{c.name}</td>
                  <td className="py-3 text-slate-600 font-mono">{c.phone || "—"}</td>
                  <td className="py-3 text-right font-mono text-slate-700">
                    <span className="font-bold">
                      {c.creditLimitMillimes > 0 ? money(c.creditLimitMillimes) : "Illimité (0 DT)"}
                    </span>
                    {isOwnerOrAdmin && (
                      <button
                        onClick={() => {
                          setEditingLimitCustomer(c);
                          setNewLimit((c.creditLimitMillimes / 1000).toFixed(3));
                        }}
                        className="ml-2 text-[10px] text-primary hover:underline"
                      >
                        Modifier
                      </button>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono font-bold">
                    <span className={c.currentCreditBalanceMillimes > 0 ? "text-amber-800" : "text-emerald-600"}>
                      {money(c.currentCreditBalanceMillimes)}
                    </span>
                  </td>
                  <td className="py-3 text-right font-mono text-slate-600">
                    {c.creditLimitMillimes > 0 ? money(c.availableCreditMillimes) : "—"}
                  </td>
                  <td className="py-3 text-right space-x-1.5">
                    {c.currentCreditBalanceMillimes > 0 && (
                      <>
                        <button
                          onClick={() => {
                            setPayingCustomer(c);
                            setPayAmount((c.currentCreditBalanceMillimes / 1000).toFixed(3));
                          }}
                          className="rounded-xl bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 transition"
                        >
                          Encaisser
                        </button>
                        {c.phone && (
                          <a
                            href={getWhatsAppReminderUrl(c)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
                          >
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => handleViewHistory(c)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                    >
                      Historique
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          Modal 1: Receive Credit Payment
         ===================================================================== */}
      {payingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-heading text-lg font-bold text-slate-900 mb-1">
              Règlement de Crédit · {payingCustomer.name}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Dette actuelle : <strong className="text-amber-700">{money(payingCustomer.currentCreditBalanceMillimes)}</strong>
            </p>

            <form onSubmit={handleReceivePayment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Montant versé (TND) :</label>
                <input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold font-mono focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode de règlement :</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["cash", "card", "check"] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`rounded-xl border py-2 text-xs font-bold capitalize transition ${
                        payMethod === m
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600"
                          : "border-slate-200 text-slate-700"
                      }`}
                    >
                      {m === "cash" ? "Espèces" : m === "card" ? "Carte TPE" : "Chèque"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Référence (Optionnel) :</label>
                <input
                  type="text"
                  placeholder="ex: Numéro chèque ou autorisation TPE..."
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setPayingCustomer(null)}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={payBusy}
                  className="rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {payBusy ? "Enregistrement…" : "Valider l'Encaissement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 2: Edit Credit Limit
         ===================================================================== */}
      {editingLimitCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-heading text-base font-bold text-slate-900 mb-1">
              Fixer le Plafond de Crédit
            </h3>
            <p className="text-xs text-slate-500 mb-4">{editingLimitCustomer.name}</p>

            <form onSubmit={handleUpdateLimit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nouveau Plafond (TND) :</label>
                <input
                  type="text"
                  required
                  placeholder="ex: 500.000"
                  value={newLimit}
                  onChange={(e) => setNewLimit(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold font-mono focus:border-primary focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">Saisir 0 pour autoriser un crédit sans limite fixée.</p>
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setEditingLimitCustomer(null)}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={limitBusy}
                  className="rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {limitBusy ? "Enregistrement…" : "Enregistrer Plafond"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 3: Customer Ledger History
         ===================================================================== */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b pb-3 mb-4">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Grand Livre Crédit · {historyCustomer.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Solde actuel : <strong className="text-amber-800 font-mono">{money(historyCustomer.currentCreditBalanceMillimes)}</strong>
                </p>
              </div>
              <button onClick={() => setHistoryCustomer(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {historyLoading ? (
                <p className="text-center py-6 text-xs text-slate-400">Chargement de l&apos;historique...</p>
              ) : historyEntries.length === 0 ? (
                <p className="text-center py-6 text-xs text-slate-400">Aucun mouvement pour ce client.</p>
              ) : (
                historyEntries.map((e) => (
                  <div key={e.id} className="flex justify-between items-center p-3 rounded-xl border border-slate-100 bg-slate-50 text-xs">
                    <div>
                      <div className="font-bold text-slate-800">
                        {e.entryType === "credit_sale" ? "Achat à Crédit (Vente POS)" : "Règlement Reçu"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(e.createdAt).toLocaleDateString("fr-FR")} à {new Date(e.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                        {e.notes ? ` · ${e.notes}` : ""}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className={`font-bold ${e.amountMillimes > 0 ? "text-amber-800" : "text-emerald-700"}`}>
                        {e.amountMillimes > 0 ? `+${money(e.amountMillimes)}` : money(e.amountMillimes)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Nouv. Solde: {money(e.balanceAfterMillimes)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

