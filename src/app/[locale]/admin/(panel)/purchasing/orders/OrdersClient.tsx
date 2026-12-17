"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { type PurchaseOrder, type Supplier, type PurchaseOrderStatus } from "@/lib/erp/purchasing";
import { updatePurchaseOrderStatusAction, getWhatsAppShareText } from "../actions";

interface Props {
  orders: PurchaseOrder[];
  suppliers: Supplier[];
}

export function OrdersClient({ orders, suppliers }: Props) {
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterSupplier, setFilterSupplier] = useState<string>("all");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  const filtered = orders.filter((o) => {
    if (filterStatus !== "all" && o.status !== filterStatus) return false;
    if (filterSupplier !== "all" && o.supplierId !== filterSupplier) return false;
    return true;
  });

  const handleShareWhatsApp = async (orderId: string) => {
    try {
      const text = await getWhatsAppShareText(orderId);
      window.open(`https://wa.me/?text=${text}`, "_blank");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur de partage WhatsApp");
    }
  };

  const handleStatusChange = (orderId: string, status: "sent" | "cancelled") => {
    if (!confirm(`Confirmer le changement de statut vers "${status}" ?`)) return;
    const formData = new FormData();
    formData.append("orderId", orderId);
    formData.append("status", status);

    startTransition(async () => {
      try {
        await updatePurchaseOrderStatusAction(formData);
        setFeedback("Statut mis à jour avec succès.");
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : "Erreur lors de la mise à jour");
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Bons de Commande Fournisseurs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Créez des bons de commande, partagez-les via WhatsApp ou PDF, et suivez les réceptions en stock.
          </p>
        </div>

        <Link
          href="/admin/purchasing/orders/new"
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 transition active:scale-98"
        >
          <span>+</span>
          <span>Nouveau Bon de Commande</span>
        </Link>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-2xs focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les statuts</option>
          <option value="draft">Brouillon</option>
          <option value="sent">Envoyé</option>
          <option value="partially_received">Partiellement reçu</option>
          <option value="received">Entièrement reçu</option>
          <option value="cancelled">Annulé</option>
        </select>

        <select
          value={filterSupplier}
          onChange={(e) => setFilterSupplier(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-2xs focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les fournisseurs</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">N° Commande</th>
              <th className="px-5 py-3.5">Fournisseur</th>
              <th className="px-5 py-3.5">Dépôt Réception</th>
              <th className="px-5 py-3.5">Date Prévue</th>
              <th className="px-5 py-3.5">Statut</th>
              <th className="px-5 py-3.5 text-right">Total TTC</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  Aucun bon de commande trouvé.
                </td>
              </tr>
            ) : (
              filtered.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/50 transition">
                  <td className="px-5 py-4 font-bold text-slate-900">
                    {o.orderNumber}
                    <div className="text-[11px] font-normal text-slate-500">
                      {new Date(o.createdAt).toLocaleDateString("fr-TN")}
                    </div>
                  </td>
                  <td className="px-5 py-4 font-semibold text-slate-900">{o.supplierName}</td>
                  <td className="px-5 py-4">{o.locationName}</td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {o.expectedDate ? new Date(o.expectedDate).toLocaleDateString("fr-TN") : "—"}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                        o.status === "received"
                          ? "bg-emerald-100 text-emerald-800"
                          : o.status === "partially_received"
                          ? "bg-amber-100 text-amber-800"
                          : o.status === "sent"
                          ? "bg-blue-100 text-blue-800"
                          : o.status === "cancelled"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {o.status === "draft"
                        ? "Brouillon"
                        : o.status === "sent"
                        ? "Envoyé"
                        : o.status === "partially_received"
                        ? "Reçu Partiel"
                        : o.status === "received"
                        ? "Reçu Complet"
                        : "Annulé"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right font-bold text-slate-900">
                    {formatTnd(o.totalTtcMillimes)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleShareWhatsApp(o.id)}
                        title="Partager par WhatsApp"
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition flex items-center gap-1"
                      >
                        <span>💬</span>
                        <span>WhatsApp</span>
                      </button>

                      {o.status !== "received" && o.status !== "cancelled" && (
                        <Link
                          href={`/admin/purchasing/orders/${o.id}/receive`}
                          className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-primary/90 transition"
                        >
                          Réceptionner
                        </Link>
                      )}

                      {o.status === "draft" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleStatusChange(o.id, "sent")}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Marquer Envoyé
                        </button>
                      )}

                      {o.status !== "cancelled" && o.status !== "received" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleStatusChange(o.id, "cancelled")}
                          className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          Annuler
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

