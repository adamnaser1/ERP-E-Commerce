"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  type SupplierInvoice,
  type Supplier,
  type PurchaseOrder,
  type SupplierInvoiceStatus,
} from "@/lib/erp/purchasing";
import {
  createSupplierInvoiceAction,
  uploadSupplierDocumentAction,
} from "../actions";

interface Props {
  invoices: SupplierInvoice[];
  suppliers: Supplier[];
  orders: PurchaseOrder[];
}

export function InvoicesClient({ invoices, suppliers, orders }: Props) {
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Form states
  const [selectedSupplierId, setSelectedSupplierId] = useState(suppliers[0]?.id || "");
  const [selectedPoId, setSelectedPoId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  const [lines, setLines] = useState<
    Array<{ description: string; qty: number; unitCostHtDinars: number; taxRatePercent: number }>
  >([{ description: "Marchandises selon bon de livraison", qty: 1, unitCostHtDinars: 0, taxRatePercent: 19 }]);

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  const filtered = invoices.filter((inv) => {
    if (filterStatus !== "all" && inv.status !== filterStatus) return false;
    return true;
  });

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      { description: "", qty: 1, unitCostHtDinars: 0, taxRatePercent: 19 },
    ]);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLineChange = (
    idx: number,
    field: string,
    val: string | number
  ) => {
    setLines((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      try {
        let attachmentUrl: string | undefined = undefined;

        if (attachmentFile) {
          const fileForm = new FormData();
          fileForm.append("file", attachmentFile);
          const uploadRes = await uploadSupplierDocumentAction(fileForm);
          attachmentUrl = uploadRes.filePath;
        }

        await createSupplierInvoiceAction({
          supplierId: selectedSupplierId,
          purchaseOrderId: selectedPoId || undefined,
          invoiceNumber,
          issueDate,
          dueDate,
          attachmentUrl,
          lines: lines.map((l) => ({
            description: l.description.trim() || "Article",
            qty: l.qty,
            unitCostHtMillimes: Math.round(l.unitCostHtDinars * 1000),
            taxRatePercent: l.taxRatePercent,
          })),
        });

        setFeedback({ type: "success", message: "Facture fournisseur enregistrée avec succès." });
        setModalOpen(false);
      } catch (err: unknown) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Erreur lors de la création de la facture",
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
            Factures Fournisseurs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Saisie des factures d&apos;achat avec pièces jointes PDF/photos privées et rapprochement à 3 voies.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 transition active:scale-98"
        >
          <span>+</span>
          <span>Saisir une Facture Fournisseur</span>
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

      {/* Filter */}
      <div className="flex items-center gap-3">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-2xs focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les statuts de paiement</option>
          <option value="pending">En attente de paiement</option>
          <option value="partially_paid">Partiellement payée</option>
          <option value="paid">Réglée</option>
          <option value="cancelled">Annulée</option>
        </select>
      </div>

      {/* Invoices Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">N° Facture</th>
              <th className="px-5 py-3.5">Fournisseur</th>
              <th className="px-5 py-3.5">Date Émission</th>
              <th className="px-5 py-3.5">Échéance</th>
              <th className="px-5 py-3.5">Statut Paiement</th>
              <th className="px-5 py-3.5 text-right">Total TTC</th>
              <th className="px-5 py-3.5 text-center">Pièce Jointe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  Aucune facture fournisseur enregistrée.
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/50 transition">
                  <td className="px-5 py-4 font-bold text-slate-900">{inv.invoiceNumber}</td>
                  <td className="px-5 py-4 font-semibold text-slate-900">{inv.supplierName}</td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {new Date(inv.issueDate).toLocaleDateString("fr-TN")}
                  </td>
                  <td className="px-5 py-4 text-xs font-semibold text-slate-700">
                    {new Date(inv.dueDate).toLocaleDateString("fr-TN")}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                        inv.status === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : inv.status === "partially_paid"
                          ? "bg-amber-100 text-amber-800"
                          : inv.status === "cancelled"
                          ? "bg-slate-100 text-slate-500"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {inv.status === "paid"
                        ? "Payée"
                        : inv.status === "partially_paid"
                        ? "Partielle"
                        : inv.status === "cancelled"
                        ? "Annulée"
                        : "Non Payée"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right font-bold text-slate-900">
                    {formatTnd(inv.totalTtcMillimes)}
                  </td>
                  <td className="px-5 py-4 text-center">
                    {inv.attachmentUrl ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        <span>📎</span>
                        <span>Privé</span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Saisie Facture Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="font-heading text-lg font-bold text-slate-900">
              Saisir une Facture Fournisseur
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Fournisseur *
                  </label>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Bon de Commande Associé (optionnel)
                  </label>
                  <select
                    value={selectedPoId}
                    onChange={(e) => setSelectedPoId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  >
                    <option value="">Aucun bon de commande lié</option>
                    {orders
                      .filter((o) => !selectedSupplierId || o.supplierId === selectedSupplierId)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber} ({formatTnd(o.totalTtcMillimes)})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    N° Facture Fournisseur *
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    required
                    placeholder="ex: F-2026-0891"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Date Facture *
                  </label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Date d&apos;Échéance *
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Document upload */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Scan ou PDF de la facture (Stockage Privé Sécurisé)
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
                />
              </div>

              {/* Lines */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Lignes de facture
                  </span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    + Ajouter une ligne
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Désignation"
                      value={line.description}
                      onChange={(e) => handleLineChange(idx, "description", e.target.value)}
                      required
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qté"
                      value={line.qty}
                      onChange={(e) =>
                        handleLineChange(idx, "qty", parseInt(e.target.value) || 1)
                      }
                      className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-center text-sm"
                    />
                    <input
                      type="number"
                      step="0.001"
                      min={0}
                      placeholder="PU HT"
                      value={line.unitCostHtDinars}
                      onChange={(e) =>
                        handleLineChange(idx, "unitCostHtDinars", parseFloat(e.target.value) || 0)
                      }
                      className="w-24 rounded-xl border border-slate-200 px-2 py-1.5 text-right text-sm"
                    />
                    <input
                      type="number"
                      placeholder="TVA %"
                      value={line.taxRatePercent}
                      onChange={(e) =>
                        handleLineChange(idx, "taxRatePercent", parseFloat(e.target.value) || 0)
                      }
                      className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-center text-sm"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLine(idx)}
                        className="text-slate-400 hover:text-rose-600 px-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 disabled:opacity-50"
                >
                  {isPending ? "Enregistrement…" : "Enregistrer la Facture"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

