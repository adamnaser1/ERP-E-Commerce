"use client";
import React from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { type TreasuryPnl } from "@/lib/erp/treasury-types";

interface Props {
  pnl: TreasuryPnl;
  currentUser: { id: string; role: string };
}

export function PnlClient({ pnl, currentUser: _currentUser }: Props) {
  const isProfitable = pnl.netIncomeMillimes >= 0;

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <Link href="/admin/treasury" className="hover:text-slate-800">Trésorerie</Link>
            <span>/</span>
            <span className="text-slate-900">Compte de Résultat</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mt-1">
            Compte de Résultat Simplifié (P&L)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Analyse de rentabilité : Chiffre d'affaires HT, coût d'achat des ventes (PMP), marge brute et charges d'exploitation.
          </p>
        </div>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <span>🖨️</span> Imprimer / Exporter PDF
        </button>
      </div>

      {/* Main Income Statement Card */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden max-w-4xl">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Période : {new Date(pnl.periodStart).toLocaleDateString("fr-TN", { month: "long", year: "numeric" })}
          </span>
          <span className="text-xs font-mono text-slate-400">Devise : TND (Dinar Tunisien)</span>
        </div>

        <div className="divide-y divide-slate-100 p-6 space-y-6">
          {/* Revenue */}
          <div>
            <div className="flex items-center justify-between py-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">1. Chiffre d'Affaires Net HT (Ventes)</h3>
                <p className="text-xs text-slate-500">Total des commandes livrées & ventes caisse enregistreuse HT</p>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900">
                {formatMillimes(pnl.revenueHtMillimes)}
              </div>
            </div>
          </div>

          {/* COGS */}
          <div>
            <div className="flex items-center justify-between py-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">2. Coût des Marchandises Vendues (COGS)</h3>
                <p className="text-xs text-slate-500">Valorisation au Coût Moyen Pondéré (PMP) des articles déstockés</p>
              </div>
              <div className="text-xl font-bold font-mono text-rose-600">
                -{formatMillimes(pnl.cogsMillimes)}
              </div>
            </div>
          </div>

          {/* Gross Margin */}
          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-slate-500 tracking-wider">Marge Commerciale Brute</span>
                <div className="text-xs text-slate-400 mt-0.5">Taux de marge : {pnl.marginRate}%</div>
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900">
                {formatMillimes(pnl.grossProfitMillimes)}
              </div>
            </div>
          </div>

          {/* Expenses */}
          <div>
            <div className="flex items-center justify-between py-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">3. Charges d'Exploitation HT (Dépenses)</h3>
                <p className="text-xs text-slate-500">Loyers, salaires, énergie, emballages, livraison, marketing</p>
              </div>
              <div className="text-xl font-bold font-mono text-rose-600">
                -{formatMillimes(pnl.expensesHtMillimes)}
              </div>
            </div>
            <div className="text-xs text-slate-400 mt-1 pl-4 flex gap-4">
              <span>TVA déductible sur charges : {formatMillimes(pnl.expensesVatMillimes)}</span>
              <span>Total charges TTC : {formatMillimes(pnl.expensesTtcMillimes)}</span>
            </div>
          </div>

          {/* Net Profit / Loss */}
          <div
            className={`rounded-2xl p-6 border ${
              isProfitable
                ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                : "bg-rose-50 border-rose-200 text-rose-950"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase font-extrabold tracking-wider text-slate-600">
                  Résultat Net d'Exploitation (EBITDA simplifié)
                </span>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isProfitable
                    ? "Votre activité dégage un bénéfice net sur cette période."
                    : "Votre activité accuse une perte nette sur cette période."}
                </p>
              </div>
              <div
                className={`text-3xl font-extrabold font-mono ${
                  isProfitable ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {isProfitable ? `+${formatMillimes(pnl.netIncomeMillimes)}` : formatMillimes(pnl.netIncomeMillimes)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

