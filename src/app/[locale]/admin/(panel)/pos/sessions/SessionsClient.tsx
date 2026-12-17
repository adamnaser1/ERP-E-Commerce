"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type Register,
  type CashSession,
  type ZReportData,
} from "@/lib/erp/pos-types";
import {
  recordCashMovementAction,
  closeSessionAction,
  getZReportAction,
} from "../actions";
import { DenominationCounter } from "@/components/pos/DenominationCounter";

interface Props {
  tenantId: string;
  registers: Register[];
  activeSession: CashSession | null;
  recentSessions: CashSession[];
  currentUser: { id: string; role: string };
}

export function SessionsClient({
  tenantId: _tenantId,
  registers: _registers,
  activeSession: initialActiveSession,
  recentSessions,
  currentUser: _currentUser,
}: Props) {
  const [activeSession, setActiveSession] = useState<CashSession | null>(initialActiveSession);

  // Cash Movement Modal
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movementType, setMovementType] = useState<"cash_in" | "cash_out">("cash_in");
  const [movementAmount, setMovementAmount] = useState<string>("");
  const [movementReason, setMovementReason] = useState<string>("");
  const [movementBusy, setMovementBusy] = useState(false);

  // Close Session Modal
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeCounts, setCloseCounts] = useState<Record<string, number>>({});
  const [closeTotal, setCloseTotal] = useState<number>(0);
  const [closeNotes, setCloseNotes] = useState<string>("");
  const [managerPin, setManagerPin] = useState<string>("");
  const [closeBusy, setCloseBusy] = useState(false);

  // Z-Report Modal
  const [zReport, setZReport] = useState<ZReportData | null>(null);
  const [zLoading, setZLoading] = useState(false);

  const money = (m: number) => formatMillimes(m, "fr", "TND");

  // Cash In / Out Handler
  const handleCashMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    const amount = Math.round(parseFloat(movementAmount.replace(",", ".")) * 1000);
    if (isNaN(amount) || amount <= 0) {
      alert("Veuillez saisir un montant valide");
      return;
    }
    if (!movementReason.trim()) {
      alert("Veuillez indiquer un motif");
      return;
    }

    setMovementBusy(true);
    try {
      const res = await recordCashMovementAction({
        sessionId: activeSession.id,
        type: movementType,
        amountMillimes: amount,
        reason: movementReason.trim(),
      });
      if (!res.ok) throw new Error(res.error);

      // Update active session expected cash
      const delta = movementType === "cash_in" ? amount : -amount;
      setActiveSession((prev) =>
        prev ? { ...prev, expectedCashMillimes: prev.expectedCashMillimes + delta } : null
      );
      setShowMovementModal(false);
      setMovementAmount("");
      setMovementReason("");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur de mouvement de caisse");
    } finally {
      setMovementBusy(false);
    }
  };

  // Close Session Handler
  const handleCloseSession = async () => {
    if (!activeSession) return;
    const diff = closeTotal - activeSession.expectedCashMillimes;
    const isSensitive = Math.abs(diff) > 10_000;

    if (isSensitive && managerPin !== "1234") {
      alert("Un écart de caisse supérieur à 10.000 TND nécessite la validation du responsable (PIN: 1234).");
      return;
    }

    setCloseBusy(true);
    try {
      const res = await closeSessionAction({
        sessionId: activeSession.id,
        countedCashMillimes: closeTotal,
        denominations: closeCounts,
        notes: closeNotes || undefined,
        managerApproved: isSensitive && managerPin === "1234",
      });

      if (!res.ok) {
        throw new Error(res.error);
      }

      const diff = "differenceMillimes" in res ? (res.differenceMillimes as number) : 0;
      alert(`Session clôturée avec succès. Écart constaté : ${money(diff)}`);
      setActiveSession(null);
      setShowCloseModal(false);
      window.location.reload();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur de clôture");
    } finally {
      setCloseBusy(false);
    }
  };

  // Fetch Z-Report for a session
  const handleViewZReport = async (sessionId: string) => {
    setZLoading(true);
    try {
      const res = await getZReportAction(sessionId);
      if (res.ok && res.report) {
        setZReport(res.report);
      } else {
        // Fallback: build visual data from session record
        const s = recentSessions.find((rs) => rs.id === sessionId);
        if (s) {
          setZReport({
            sessionId: s.id,
            registerName: s.registerName || "Caisse",
            status: s.status,
            openedAt: s.openedAt,
            closedAt: s.closedAt,
            openingFloatMillimes: s.openingFloatMillimes,
            expectedCashMillimes: s.expectedCashMillimes,
            countedCashMillimes: s.countedCashMillimes,
            differenceMillimes: s.differenceMillimes,
            salesCount: 0,
            salesTotalMillimes: 0,
            cashPaymentsMillimes: 0,
            cardPaymentsMillimes: 0,
            checkPaymentsMillimes: 0,
            creditPaymentsMillimes: 0,
            totalTaxMillimes: 0,
            totalDiscountsMillimes: 0,
            cashInMillimes: 0,
            cashOutMillimes: 0,
          });
        }
      }
    } catch {
      // fallback
      const s = recentSessions.find((rs) => rs.id === sessionId);
      if (s) {
        setZReport({
          sessionId: s.id,
          registerName: s.registerName || "Caisse",
          status: s.status,
          openedAt: s.openedAt,
          closedAt: s.closedAt,
          openingFloatMillimes: s.openingFloatMillimes,
          expectedCashMillimes: s.expectedCashMillimes,
          countedCashMillimes: s.countedCashMillimes,
          differenceMillimes: s.differenceMillimes,
          salesCount: 0,
          salesTotalMillimes: 0,
          cashPaymentsMillimes: 0,
          cardPaymentsMillimes: 0,
          checkPaymentsMillimes: 0,
          creditPaymentsMillimes: 0,
          totalTaxMillimes: 0,
          totalDiscountsMillimes: 0,
          cashInMillimes: 0,
          cashOutMillimes: 0,
        });
      }
    } finally {
      setZLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-slate-900">Sessions de Caisse & Rapports Z</h1>
          <p className="text-xs text-slate-500">
            Gestion du tiroir-caisse, mouvements d&apos;espèces (entrées/sorties), comptage des coupures tunisiennes et clôtures journalières.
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

      {/* Active Session Status Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <span
              className={`flex size-12 items-center justify-center rounded-2xl text-2xl shadow-xs ${
                activeSession ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
              }`}
            >
              {activeSession ? "🟢" : "🔒"}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-lg font-bold text-slate-900">
                  {activeSession ? `Session Ouverte · ${activeSession.registerName}` : "Aucune session active"}
                </h2>
                {activeSession && (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-700">
                    En cours
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {activeSession
                  ? `Ouverte le ${new Date(activeSession.openedAt).toLocaleDateString("fr-FR")} à ${new Date(
                      activeSession.openedAt
                    ).toLocaleTimeString("fr-FR")}`
                  : "Le tiroir-caisse est actuellement verrouillé."}
              </p>
            </div>
          </div>

          {activeSession ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl bg-slate-50 px-4 py-2 text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400">Fond Initial</span>
                <div className="font-mono text-sm font-extrabold text-slate-800">
                  {money(activeSession.openingFloatMillimes)}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 px-4 py-2 text-right">
                <span className="text-[10px] uppercase font-bold text-emerald-600">Espèces Théoriques</span>
                <div className="font-mono text-base font-black text-emerald-700">
                  {money(activeSession.expectedCashMillimes)}
                </div>
              </div>

              <button
                onClick={() => setShowMovementModal(true)}
                className="rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
              >
                ± Entrée / Sortie
              </button>

              <button
                onClick={() => {
                  setCloseCounts({});
                  setCloseTotal(0);
                  setShowCloseModal(true);
                }}
                className="rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-rose-700 transition"
              >
                Clôturer la Caisse
              </button>
            </div>
          ) : (
            <Link
              href="/admin/pos"
              className="rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-slate-800"
            >
              Ouvrir une Caisse
            </Link>
          )}
        </div>
      </div>

      {/* History of Past Sessions */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="font-heading text-base font-bold text-slate-900 mb-4">
          Historique des Clôtures & Rapports Z
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-3">Caisse</th>
                <th className="pb-3">Ouverture</th>
                <th className="pb-3">Clôture</th>
                <th className="pb-3 text-right">Fond Initial</th>
                <th className="pb-3 text-right">Espèces Attendues</th>
                <th className="pb-3 text-right">Espèces Comptées</th>
                <th className="pb-3 text-right">Écart</th>
                <th className="pb-3 text-center">Statut</th>
                <th className="pb-3 text-right">Rapport</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentSessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 transition">
                  <td className="py-3 font-semibold text-slate-900">{s.registerName}</td>
                  <td className="py-3 text-slate-600">
                    {new Date(s.openedAt).toLocaleDateString("fr-FR")} {new Date(s.openedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </td>
                  <td className="py-3 text-slate-600">
                    {s.closedAt
                      ? `${new Date(s.closedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                      : "—"}
                  </td>
                  <td className="py-3 text-right font-mono text-slate-700">{money(s.openingFloatMillimes)}</td>
                  <td className="py-3 text-right font-mono font-bold text-slate-900">{money(s.expectedCashMillimes)}</td>
                  <td className="py-3 text-right font-mono font-bold text-slate-900">
                    {s.status === "closed" ? money(s.countedCashMillimes) : "—"}
                  </td>
                  <td className="py-3 text-right font-mono font-bold">
                    {s.status === "closed" ? (
                      <span className={s.differenceMillimes === 0 ? "text-emerald-600" : s.differenceMillimes > 0 ? "text-blue-600" : "text-rose-600"}>
                        {s.differenceMillimes > 0 ? `+${money(s.differenceMillimes)}` : money(s.differenceMillimes)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-3 text-center">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        s.status === "open"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.status === "open" ? "En cours" : "Clôturée"}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => handleViewZReport(s.id)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                    >
                      Rapport Z
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          Modal: Cash-In / Cash-Out
         ===================================================================== */}
      {showMovementModal && activeSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-heading text-lg font-bold text-slate-900 mb-3">
              Mouvement de Caisse (Espèces)
            </h3>

            <form onSubmit={handleCashMovement} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMovementType("cash_in")}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                    movementType === "cash_in"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  + Dépôt / Entrée
                </button>
                <button
                  type="button"
                  onClick={() => setMovementType("cash_out")}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                    movementType === "cash_out"
                      ? "border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-600"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  − Retrait / Sortie
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Montant en TND :</label>
                <input
                  type="text"
                  required
                  placeholder="ex: 50.000"
                  value={movementAmount}
                  onChange={(e) => setMovementAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold font-mono focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motif / Justification :</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Paiement coursier, apport petite monnaie..."
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setShowMovementModal(false)}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={movementBusy}
                  className="rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  {movementBusy ? "Enregistrement…" : "Enregistrer Mouvement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal: Close Session & Count Float
         ===================================================================== */}
      {showCloseModal && activeSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl my-8">
            <h3 className="font-heading text-lg font-bold text-slate-900 mb-2">
              Clôture de Caisse · {activeSession.registerName}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Comptez le tiroir-caisse physique. Le système comparera le montant réel avec les espèces attendues.
            </p>

            <DenominationCounter
              counts={closeCounts}
              onChange={(counts, total) => {
                setCloseCounts(counts);
                setCloseTotal(total);
              }}
            />

            {/* Reconciliation Comparison Box */}
            <div className="mt-4 rounded-2xl bg-slate-900 p-4 text-white space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Espèces Théoriques Attendues :</span>
                <span className="font-mono">{money(activeSession.expectedCashMillimes)}</span>
              </div>
              <div className="flex justify-between">
                <span>Espèces Réelles Comptées :</span>
                <span className="font-mono font-bold text-emerald-400">{money(closeTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-700 pt-1 text-sm font-bold">
                <span>Écart constaté :</span>
                <span
                  className={
                    closeTotal - activeSession.expectedCashMillimes === 0
                      ? "text-emerald-400"
                      : closeTotal - activeSession.expectedCashMillimes > 0
                      ? "text-blue-400"
                      : "text-rose-400"
                  }
                >
                  {closeTotal - activeSession.expectedCashMillimes > 0 ? "+" : ""}
                  {money(closeTotal - activeSession.expectedCashMillimes)}
                </span>
              </div>
            </div>

            {Math.abs(closeTotal - activeSession.expectedCashMillimes) > 10_000 && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <span className="font-bold">⚠️ Écart supérieur à 10.000 TND :</span>
                <p className="text-[11px] mt-0.5">La validation du responsable est requise pour clôturer cette caisse.</p>
                <input
                  type="password"
                  placeholder="PIN Responsable (1234)"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-rose-300 bg-white px-2 py-1 text-xs"
                />
              </div>
            )}

            <div className="mt-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remarques de clôture :</label>
              <textarea
                placeholder="Notes éventuelles..."
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-slate-200 p-2 text-xs"
              />
            </div>

            <div className="mt-4 flex items-center justify-between border-t pt-4">
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="text-xs text-slate-500 hover:underline"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleCloseSession}
                disabled={closeBusy}
                className="rounded-2xl bg-rose-600 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-rose-700 disabled:opacity-50"
              >
                {closeBusy ? "Clôture en cours…" : "Confirmer la Clôture et Générer Z"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal: Printable Z-Report
         ===================================================================== */}
      {zReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl my-8">
            <div className="flex justify-between items-center border-b pb-3 mb-4">
              <h3 className="font-heading text-base font-bold text-slate-900">Rapport Z de Caisse</h3>
              <button onClick={() => setZReport(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            {/* Z-Report Thermal Preview */}
            <div className="rounded-xl border border-dashed border-slate-400 bg-slate-50/50 p-4 font-mono text-[11px] space-y-2">
              <div className="text-center font-bold pb-2 border-b border-dashed border-slate-400">
                <div className="text-sm">RAPPORT Z DE CAISSE</div>
                <div className="text-[10px] text-slate-600">{zReport.registerName}</div>
                <div className="text-[9px] text-slate-500">
                  Ouvert: {new Date(zReport.openedAt).toLocaleTimeString("fr-FR")} · Fermé: {zReport.closedAt ? new Date(zReport.closedAt).toLocaleTimeString("fr-FR") : "En cours"}
                </div>
              </div>

              <div className="space-y-1 py-1 border-b border-dashed border-slate-400">
                <div className="flex justify-between">
                  <span>Fond Initial :</span>
                  <span>{money(zReport.openingFloatMillimes)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Espèces Attendues :</span>
                  <span>{money(zReport.expectedCashMillimes)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Espèces Comptées :</span>
                  <span>{money(zReport.countedCashMillimes)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Écart de Caisse :</span>
                  <span>{money(zReport.differenceMillimes)}</span>
                </div>
              </div>

              <div className="space-y-1 py-1">
                <div className="flex justify-between font-bold">
                  <span>Total Ventes :</span>
                  <span>{money(zReport.salesTotalMillimes)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                  <span>Espèces :</span>
                  <span>{money(zReport.cashPaymentsMillimes)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                  <span>Cartes TPE :</span>
                  <span>{money(zReport.cardPaymentsMillimes)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                  <span>Chèques :</span>
                  <span>{money(zReport.checkPaymentsMillimes)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                  <span>Crédits accordés :</span>
                  <span>{money(zReport.creditPaymentsMillimes)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 rounded-2xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-slate-800"
              >
                Imprimer Rapport Z
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
