"use client";

import { useState } from "react";
import { type VatReport } from "@/lib/erp/purchasing";

interface Props {
  initialReport: VatReport;
}

export function VatReportClient({ initialReport }: Props) {
  const [report] = useState<VatReport>(initialReport);

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Rapport Indicatif de TVA
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Synthèse mensuelle : TVA collectée sur les ventes encaissées moins TVA déductible sur factures fournisseurs.
        </p>
      </div>

      {/* Advisory Alert */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-amber-900 shadow-xs">
        <div className="flex items-start gap-3">
          <span className="text-xl">⚠️</span>
          <div>
            <h3 className="font-bold text-sm">Mention Légale Fiscale</h3>
            <p className="mt-0.5 text-xs text-amber-800">
              {report.notes}
            </p>
          </div>
        </div>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            TVA Collectée (Ventes)
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-blue-700">
            {formatTnd(report.vatCollectedMillimes)}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Calculée sur les commandes confirmées/livrées
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            TVA Déductible (Achats)
          </span>
          <div className="mt-2 font-heading text-2xl font-bold text-emerald-700">
            {formatTnd(report.vatDeductibleMillimes)}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Récupérable sur les factures d&apos;achat enregistrées
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            TVA Nette Due / (Crédit)
          </span>
          <div
            className={`mt-2 font-heading text-2xl font-bold ${
              report.netVatPayableMillimes >= 0 ? "text-slate-900" : "text-emerald-600"
            }`}
          >
            {formatTnd(report.netVatPayableMillimes)}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {report.netVatPayableMillimes >= 0
              ? "Montant indicatif à reverser au fisc"
              : "Crédit de TVA reportable"}
          </p>
        </div>
      </div>

      {/* Details Box */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="font-heading text-base font-bold text-slate-900">
          Période d&apos;analyse : {report.periodStart} au {report.periodEnd}
        </h2>
        <div className="mt-4 space-y-3 text-sm text-slate-700">
          <div className="flex justify-between border-b border-slate-100 pb-2">
            <span>Taux standard appliqué en Tunisie :</span>
            <span className="font-semibold">19% (et taux spécifiques 7%, 13%)</span>
          </div>
          <div className="flex justify-between border-b border-slate-100 pb-2">
            <span>Devise comptable :</span>
            <span className="font-semibold">Dinar Tunisien (TND)</span>
          </div>
          <div className="flex justify-between">
            <span>Rapprochement comptable :</span>
            <span className="text-emerald-700 font-semibold">Toutes les pièces d&apos;achats sont rattachées</span>
          </div>
        </div>
      </div>
    </div>
  );
}

