"use client";

import { useState, useTransition } from "react";
import {
  type PayablesAging,
  type Supplier,
  type SupplierInvoice,
  type PaymentMethod,
} from "@/lib/erp/purchasing";
import { recordSupplierPaymentAction } from "../actions";

interface Props {
  aging: PayablesAging[];
  suppliers: Supplier[];
  pendingInvoices: SupplierInvoice[];
}

export function PayablesAgingClient({ aging, suppliers, pendingInvoices }: Props) {
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>("");
  const [amountDinars, setAmountDinars] = useState<number>(0);
  const [method, setMethod] = useState<PaymentMethod>("check");
  const [reference, setReference] = useState<string>("");
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [notes, setNotes] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  const totalAllDue = aging.reduce((sum, a) => sum + a.totalDueMillimes, 0);
  const total0to30 = aging.reduce((sum, a) => sum + a.current0to30Millimes, 0);
  const total31to60 = aging.reduce((sum, a) => sum + a.aging31to60Millimes, 0);
  const total60Plus = aging.reduce((sum, a) => sum + a.aging60PlusMillimes, 0);

  const openPaymentForSupplier = (supplierId: string) => {
    setSelectedSupplierId(supplierId);
    setSelectedInvoiceId("");
    setAmountDinars(0);
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId) return;
    if (amountDinars <= 0) {
      alert("Le montant doit être supérieur à 0.");
      return;
    }

    setFeedback(null);
    const formData = new FormData();
    formData.append("supplierId", selectedSupplierId);
    if (selectedInvoiceId) formData.append("invoiceId", selectedInvoiceId);
    formData.append("amountMillimes", String(Math.round(amountDinars * 1000)));
    formData.append("method", method);
    formData.append("paymentDate", paymentDate);
    if (reference) formData.append("reference", reference);
    if (notes) formData.append("notes", notes);

    startTransition(async () => {
      try {
        await recordSupplierPaymentAction(formData);
        setFeedback({ type: "success", message: "Règlement fournisseur enregistré avec succès." });
        setPaymentModalOpen(false);
      } catch (err: unknown) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Erreur lors de l'enregistrement",
        });
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Échéancier des Dettes Fournisseurs (Aging Report)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Suivi des factures échues par tranche d&apos;âge (0-30j, 31-60j, +60j) et enregistrement des règlements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedSupplierId(suppliers[0]?.id || "");
            setPaymentModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 transition active:scale-98"
        >
          <span>💳</span>
          <span>Enregistrer un Paiement</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl p-4 text-sm font-medium ${
            feedback.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Dettes Échues
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-slate-900">
            {formatTnd(totalAllDue)}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Courant (0 - 30 jours)
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-emerald-800">
            {formatTnd(total0to30)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            En retard (31 - 60 jours)
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-amber-800">
            {formatTnd(total31to60)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-5 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
            Très en retard (+60 jours)
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-rose-800">
            {formatTnd(total60Plus)}
          </div>
        </div>
      </div>

      {/* Aging Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Fournisseur</th>
              <th className="px-5 py-3.5 text-center">Factures en attente</th>
              <th className="px-5 py-3.5 text-right">0 - 30 Jours</th>
              <th className="px-5 py-3.5 text-right">31 - 60 Jours</th>
              <th className="px-5 py-3.5 text-right">+60 Jours</th>
              <th className="px-5 py-3.5 text-right">Total Dû</th>
              <th className="px-5 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {aging.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  Aucune dette fournisseur en attente. Tout est à jour !
                </td>
              </tr>
            ) : (
              aging.map((a) => (
                <tr key={a.supplierId} className="hover:bg-slate-50/50 transition">
                  <td className="px-5 py-4 font-bold text-slate-900">{a.supplierName}</td>
                  <td className="px-5 py-4 text-center text-xs font-semibold text-slate-600">
                    {a.invoicesCount}
                  </td>
                  <td className="px-5 py-4 text-right text-emerald-700 font-semibold">
                    {formatTnd(a.current0to30Millimes)}
                  </td>
                  <td className="px-5 py-4 text-right text-amber-700 font-semibold">
                    {formatTnd(a.aging31to60Millimes)}
                  </td>
                  <td className="px-5 py-4 text-right text-rose-700 font-bold">
                    {formatTnd(a.aging60PlusMillimes)}
                  </td>
                  <td className="px-5 py-4 text-right font-bold text-slate-900">
                    {formatTnd(a.totalDueMillimes)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => openPaymentForSupplier(a.supplierId)}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-primary/90 transition"
                    >
                      Payer
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payment Dialog */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="font-heading text-lg font-bold text-slate-900">
              Enregistrer un Règlement Fournisseur
            </h2>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Fournisseur *
                </label>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => {
                    setSelectedSupplierId(e.target.value);
                    setSelectedInvoiceId("");
                  }}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="">Sélectionner un fournisseur...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Facture associée (optionnel)
                </label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => {
                    setSelectedInvoiceId(e.target.value);
                    const inv = pendingInvoices.find((i) => i.id === e.target.value);
                    if (inv) {
                      setAmountDinars(inv.totalTtcMillimes / 1000);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="">Paiement global / acompte sur compte</option>
                  {pendingInvoices
                    .filter((i) => !selectedSupplierId || i.supplierId === selectedSupplierId)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.invoiceNumber} (Échéance : {new Date(i.dueDate).toLocaleDateString("fr-TN")} -{" "}
                        {formatTnd(i.totalTtcMillimes)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Montant Réglé (TND) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={amountDinars}
                    onChange={(e) => setAmountDinars(parseFloat(e.target.value) || 0)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-bold focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Mode de Règlement *
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  >
                    <option value="check">Chèque bancaire</option>
                    <option value="bank_transfer">Virement bancaire</option>
                    <option value="cash">Espèces</option>
                    <option value="other">Autre / Traite</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Date du règlement *
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    N° Chèque / Réf Virement
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="ex: CHQ-984124"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Remarques
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 disabled:opacity-50"
                >
                  {isPending ? "Enregistrement…" : "Valider le Paiement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

