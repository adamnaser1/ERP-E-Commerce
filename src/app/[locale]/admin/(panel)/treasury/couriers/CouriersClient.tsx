"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type CourierSettlement,
  type MoneyAccount,
} from "@/lib/erp/treasury-types";
import { settleCourierBatchAction } from "../actions";

interface Props {
  settlements: CourierSettlement[];
  accounts: MoneyAccount[];
  pendingCod: { count: number; totalMillimes: number };
  currentUser: { id: string; role: string };
}

export function CouriersClient({
  settlements: initialSettlements,
  accounts,
  pendingCod,
  currentUser: _currentUser,
}: Props) {
  const [settlements, setSettlements] = useState<CourierSettlement[]>(initialSettlements);
  const [showModal, setShowModal] = useState(false);

  // Form states
  const [courierName, setCourierName] = useState("Aramex");
  const [settlementRef, setSettlementRef] = useState("");
  const [moneyAccountId, setMoneyAccountId] = useState(accounts[0]?.id || "");
  const [grossTnd, setGrossTnd] = useState("");
  const [feesTnd, setFeesTnd] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const grossMillimes = Math.round(parseFloat(grossTnd || "0") * 1000);
  const feesMillimes = Math.round(parseFloat(feesTnd || "0") * 1000);
  const netMillimes = Math.max(0, grossMillimes - feesMillimes);

  const totalCollected = settlements.reduce((sum, s) => sum + s.grossCollectedMillimes, 0);
  const totalFees = settlements.reduce((sum, s) => sum + s.deliveryFeesMillimes, 0);
  const totalNet = settlements.reduce((sum, s) => sum + s.netRemittedMillimes, 0);

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (grossMillimes <= 0) {
      alert("Le montant brut collecté doit être supérieur à zéro");
      return;
    }
    if (feesMillimes > grossMillimes) {
      alert("Les frais de livraison ne peuvent pas dépasser le montant collecté");
      return;
    }
    if (!settlementRef.trim()) {
      alert("La référence du bordereau est obligatoire");
      return;
    }

    setBusy(true);
    try {
      const res = await settleCourierBatchAction({
        courierName: courierName.trim(),
        settlementRef: settlementRef.trim(),
        grossCollectedMillimes: grossMillimes,
        deliveryFeesMillimes: feesMillimes,
        moneyAccountId,
        notes: notes.trim() || undefined,
      });

      if (res.ok) {
        const acc = accounts.find((a) => a.id === moneyAccountId);
        const newSettle: CourierSettlement = {
          id: res.settlementId,
          tenantId: "",
          settlementNumber: res.settlementNumber,
          courierName: courierName.trim(),
          settlementRef: settlementRef.trim(),
          grossCollectedMillimes: grossMillimes,
          deliveryFeesMillimes: feesMillimes,
          netRemittedMillimes: netMillimes,
          moneyAccountId,
          orderIds: [],
          notes: notes.trim() || null,
          settledAt: new Date().toISOString(),
          createdBy: null,
          createdAt: new Date().toISOString(),
          moneyAccountName: acc?.name,
        };

        setSettlements([newSettle, ...settlements]);
        setShowModal(false);
        setGrossTnd("");
        setFeesTnd("");
        setSettlementRef("");
        setNotes("");
      } else {
        alert(res.error || "Erreur lors de l'enregistrement du bordereau");
      }
    } finally {
      setBusy(false);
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
            <span className="text-slate-900">Règlements Livreurs</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mt-1">
            Bordereaux de Décharge Transporteurs (COD)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Suivi des encaissements contre-remboursement, déduction des frais de livraison et virements nets en compte.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          <span>+</span> Enregistrer un Bordereau de Décharge
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs uppercase font-medium text-slate-400">Total Encaissé Brut</span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
            {formatMillimes(totalCollected)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs uppercase font-medium text-slate-400">Frais de Livraison Retenus</span>
          <div className="text-2xl font-extrabold text-rose-600 font-mono mt-1">
            {formatMillimes(totalFees)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs uppercase font-medium text-slate-400">Net Reversé en Compte</span>
          <div className="text-2xl font-extrabold text-emerald-600 font-mono mt-1">
            {formatMillimes(totalNet)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs uppercase font-medium text-slate-400">Créance en Cours (Non Soldée)</span>
          <div className="text-2xl font-extrabold text-amber-600 font-mono mt-1">
            {formatMillimes(pendingCod.totalMillimes)}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{pendingCod.count} colis livrés en attente de décharge</p>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">Historique des Règlements Reçus</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 font-medium">
              <tr>
                <th className="px-6 py-3">Numéro</th>
                <th className="px-6 py-3">Transporteur</th>
                <th className="px-6 py-3">Réf. Bordereau</th>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Compte Crédité</th>
                <th className="px-6 py-3 text-right">Collecté Brut</th>
                <th className="px-6 py-3 text-right">Frais Déduits</th>
                <th className="px-6 py-3 text-right">Net Reversé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {settlements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    Aucun bordereau transporteur enregistré pour l'instant.
                  </td>
                </tr>
              ) : (
                settlements.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-mono text-xs font-bold text-slate-900">{s.settlementNumber}</td>
                    <td className="px-6 py-3 font-semibold text-slate-900">{s.courierName}</td>
                    <td className="px-6 py-3 text-xs font-mono text-slate-600">{s.settlementRef}</td>
                    <td className="px-6 py-3 text-xs text-slate-500">
                      {new Date(s.settledAt).toLocaleDateString("fr-TN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600">{s.moneyAccountName || "Compte"}</td>
                    <td className="px-6 py-3 text-right font-mono text-xs text-slate-600">
                      {formatMillimes(s.grossCollectedMillimes)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs text-rose-600">
                      -{formatMillimes(s.deliveryFeesMillimes)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-bold text-sm text-emerald-600">
                      +{formatMillimes(s.netRemittedMillimes)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settle Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">Enregistrer un Décompte Livreur (Bordereau)</h3>
            <p className="mt-1 text-xs text-slate-500">
              Décharge des colis livrés, déduction des frais transporteur et crédit automatique du montant net sur votre compte.
            </p>

            <form onSubmit={handleSettle} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nom du Transporteur</label>
                  <input
                    type="text"
                    required
                    placeholder="ex: Aramex, Yalidine, Rapide-Poste"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Réf. Bordereau / Chèque</label>
                  <input
                    type="text"
                    required
                    placeholder="ex: BOR-2026-4401"
                    value={settlementRef}
                    onChange={(e) => setSettlementRef(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Compte Bénéficiaire du Versement</label>
                <select
                  value={moneyAccountId}
                  onChange={(e) => setMoneyAccountId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatMillimes(acc.currentBalanceMillimes)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Montant Brut Collecté (TND)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    placeholder="ex: 1250.000"
                    value={grossTnd}
                    onChange={(e) => setGrossTnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Frais de Livraison Déduits (TND)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    required
                    placeholder="ex: 75.000"
                    value={feesTnd}
                    onChange={(e) => setFeesTnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Net Remitted Preview Pill */}
              <div className="rounded-xl bg-slate-900 p-3.5 text-white flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase text-slate-400">Net Reversé sur Compte</div>
                  <div className="text-xl font-extrabold text-emerald-400 font-mono mt-0.5">
                    +{formatMillimes(netMillimes)}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-300">
                  Brut: {formatMillimes(grossMillimes)} <br />
                  Frais: -{formatMillimes(feesMillimes)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarques / Observations</label>
                <input
                  type="text"
                  placeholder="ex: Virement reçu sur compte BIAT"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? "Enregistrement..." : "Valider le Décompte"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
