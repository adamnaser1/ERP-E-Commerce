"use client";

import Link from "next/link";
import { type PurchaseOrder, type PayablesAging } from "@/lib/erp/purchasing";

interface Props {
  suppliersCount: number;
  totalPayablesDueMillimes: number;
  pendingOrdersCount: number;
  draftOrdersCount: number;
  suggestionsCount: number;
  recentOrders: PurchaseOrder[];
  agingSummary: PayablesAging[];
}

export function PurchasingOverviewClient({
  suppliersCount,
  totalPayablesDueMillimes,
  pendingOrdersCount,
  draftOrdersCount,
  suggestionsCount,
  recentOrders,
  agingSummary,
}: Props) {
  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Achats & Gestion Fournisseurs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Commandes d&apos;achats, réceptions directes en stock, échéancier des dettes et suggestions de réapprovisionnement.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/purchasing/orders/new"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 transition active:scale-98"
          >
            <span>+</span>
            <span>Nouveau Bon de Commande</span>
          </Link>
          <Link
            href="/admin/purchasing/suppliers"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>🏭</span>
            <span>Fournisseurs</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Dettes Fournisseurs
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 font-bold">
              ⏳
            </span>
          </div>
          <div className="mt-3 font-heading text-2xl font-bold text-slate-900">
            {formatTnd(totalPayablesDueMillimes)}
          </div>
          <Link
            href="/admin/purchasing/payables"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Voir l&apos;échéancier →
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Commandes en cours
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700 font-bold">
              🚚
            </span>
          </div>
          <div className="mt-3 font-heading text-2xl font-bold text-slate-900">
            {pendingOrdersCount}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {draftOrdersCount} brouillon(s) à valider
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Fournisseurs actifs
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 font-bold">
              🏭
            </span>
          </div>
          <div className="mt-3 font-heading text-2xl font-bold text-slate-900">
            {suppliersCount}
          </div>
          <Link
            href="/admin/purchasing/suppliers"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Répertoire fournisseurs →
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Réappro Recommandé
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-700 font-bold">
              ⚠️
            </span>
          </div>
          <div className="mt-3 font-heading text-2xl font-bold text-rose-600">
            {suggestionsCount} article(s)
          </div>
          <Link
            href="/admin/purchasing/suggestions"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
          >
            Générer les commandes →
          </Link>
        </div>
      </div>

      {/* Grid: Recent Orders & Payables summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Orders */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="font-heading text-lg font-bold text-slate-900">
              Derniers Bons de Commande
            </h2>
            <Link
              href="/admin/purchasing/orders"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Voir tout ({recentOrders.length}) →
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {recentOrders.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Aucun bon de commande pour le moment.
              </p>
            ) : (
              recentOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{o.orderNumber}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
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
                          ? "Partiel"
                          : o.status === "received"
                          ? "Reçu"
                          : "Annulé"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {o.supplierName} · {o.locationName}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-slate-900">{formatTnd(o.totalTtcMillimes)}</span>
                    <div className="mt-1">
                      {o.status !== "received" && o.status !== "cancelled" ? (
                        <Link
                          href={`/admin/purchasing/orders/${o.id}/receive`}
                          className="text-xs font-semibold text-emerald-600 hover:underline"
                        >
                          Réceptionner →
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Payables aging breakdown */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="font-heading text-lg font-bold text-slate-900">
              Dettes par Fournisseur
            </h2>
            <Link
              href="/admin/purchasing/payables"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Échéancier complet →
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {agingSummary.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Toutes les factures fournisseurs sont réglées.
              </p>
            ) : (
              agingSummary.map((a) => (
                <div key={a.supplierId} className="flex items-center justify-between py-3.5">
                  <div>
                    <span className="font-semibold text-slate-900">{a.supplierName}</span>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {a.invoicesCount} facture(s) en attente
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-slate-900">{formatTnd(a.totalDueMillimes)}</span>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {a.aging60PlusMillimes > 0 ? (
                        <span className="font-semibold text-rose-600">
                          {formatTnd(a.aging60PlusMillimes)} (+60j)
                        </span>
                      ) : (
                        <span>À jour</span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

