"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { type PurchaseOrder, type GoodsReceipt } from "@/lib/erp/purchasing";
import { receiveGoodsAction } from "../../../actions";

interface Props {
  order: PurchaseOrder;
  existingReceipts: GoodsReceipt[];
}

export function ReceiveOrderClient({ order, existingReceipts }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Prepopulate with remaining quantities
  const [receiveQuantities, setReceiveQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const line of order.lines ?? []) {
      const remaining = Math.max(0, line.qtyOrdered - line.qtyReceived);
      initial[line.id] = remaining;
    }
    return initial;
  });

  const [receiveCosts, setReceiveCosts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const line of order.lines ?? []) {
      initial[line.id] = line.unitCostHtMillimes;
    }
    return initial;
  });

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  const handleReceiveAll = () => {
    const all: Record<string, number> = {};
    for (const line of order.lines ?? []) {
      all[line.id] = Math.max(0, line.qtyOrdered - line.qtyReceived);
    }
    setReceiveQuantities(all);
  };

  const handleClearAll = () => {
    const zero: Record<string, number> = {};
    for (const line of order.lines ?? []) {
      zero[line.id] = 0;
    }
    setReceiveQuantities(zero);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const linesToReceive = (order.lines ?? [])
      .map((l) => ({
        poLineId: l.id,
        qtyReceived: Number(receiveQuantities[l.id] || 0),
        unitCostHtMillimes: Number(receiveCosts[l.id] || l.unitCostHtMillimes),
      }))
      .filter((l) => l.qtyReceived > 0);

    if (linesToReceive.length === 0) {
      setErrorMsg("Veuillez saisir au moins une quantité à réceptionner (> 0).");
      return;
    }

    // Idempotency key per submission
    const idempotencyKey = `rcv-${order.id}-${Date.now()}`;

    startTransition(async () => {
      try {
        const { result } = await receiveGoodsAction({
          purchaseOrderId: order.id,
          lines: linesToReceive,
          idempotencyKey,
        });

        setSuccessMsg(
          `Réception ${result.receiptNumber} enregistrée avec succès ! Le stock et le coût moyen pondéré (PMP) ont été mis à jour.`
        );
        router.refresh();
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : "Erreur lors de la réception");
      }
    });
  };

  const isFullyReceived = order.status === "received";

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/purchasing/orders"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            ← Retour aux bons de commande
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Réception : {order.orderNumber}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                order.status === "received"
                  ? "bg-emerald-100 text-emerald-800"
                  : order.status === "partially_received"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-blue-100 text-blue-800"
              }`}
            >
              {order.status === "received"
                ? "Entièrement Reçu"
                : order.status === "partially_received"
                ? "Partiellement Reçu"
                : "En attente"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Fournisseur : <strong className="text-slate-900">{order.supplierName}</strong> · Dépôt de destination :{" "}
            <strong className="text-slate-900">{order.locationName}</strong>
          </p>
        </div>

        {!isFullyReceived && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReceiveAll}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Tout réceptionner
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50"
            >
              Effacer les quantités
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Reception Form */}
      {!isFullyReceived ? (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="border-b border-slate-100 p-4">
              <h2 className="font-heading text-base font-bold text-slate-900">
                Saisie des articles reçus en entrepôt
              </h2>
              <p className="text-xs text-slate-500">
                Indiquez les quantités physiquement livrées et contrôlées. Les réceptions partielles sont autorisées.
              </p>
            </div>

            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Article</th>
                  <th className="px-5 py-3.5 text-center">Commandé</th>
                  <th className="px-5 py-3.5 text-center">Déjà Reçu</th>
                  <th className="px-5 py-3.5 text-center">Reste</th>
                  <th className="px-5 py-3.5 w-36 text-center">Quantité Reçue</th>
                  <th className="px-5 py-3.5 w-40 text-right">Coût Unitaire HT (TND)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {(order.lines ?? []).map((l) => {
                  const remaining = Math.max(0, l.qtyOrdered - l.qtyReceived);
                  const isDone = remaining === 0;

                  return (
                    <tr
                      key={l.id}
                      className={`hover:bg-slate-50/50 transition ${
                        isDone ? "bg-slate-50/40 opacity-75" : ""
                      }`}
                    >
                      <td className="px-5 py-4">
                        <span className="font-semibold text-slate-900">{l.productName}</span>
                        {l.variantSku && (
                          <div className="font-mono text-xs text-slate-400">{l.variantSku}</div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-center font-bold text-slate-900">{l.qtyOrdered}</td>
                      <td className="px-5 py-4 text-center text-emerald-700 font-semibold">{l.qtyReceived}</td>
                      <td className="px-5 py-4 text-center">
                        <span
                          className={`font-bold ${remaining > 0 ? "text-amber-600" : "text-slate-400"}`}
                        >
                          {remaining}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <input
                          type="number"
                          min={0}
                          max={remaining}
                          disabled={isDone}
                          value={receiveQuantities[l.id] || 0}
                          onChange={(e) =>
                            setReceiveQuantities((prev) => ({
                              ...prev,
                              [l.id]: Math.min(remaining, Math.max(0, parseInt(e.target.value) || 0)),
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-200 px-3 py-1.5 text-center font-bold text-slate-900 focus:border-primary focus:outline-none disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <input
                          type="number"
                          step="0.001"
                          min={0}
                          disabled={isDone}
                          value={((receiveCosts[l.id] || l.unitCostHtMillimes) / 1000).toFixed(3)}
                          onChange={(e) =>
                            setReceiveCosts((prev) => ({
                              ...prev,
                              [l.id]: Math.round(parseFloat(e.target.value || "0") * 1000),
                            }))
                          }
                          className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-right font-medium text-slate-900 focus:border-primary focus:outline-none disabled:bg-slate-100"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 bg-slate-50/50">
              <Link
                href="/admin/purchasing/orders"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Retour
              </Link>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-xl bg-emerald-600 px-6 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {isPending ? "Validation de la réception…" : "Confirmer la réception en stock"}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 text-center text-emerald-900">
          <p className="font-heading text-lg font-bold">
            Ce bon de commande a été entièrement réceptionné en stock.
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            Tous les mouvements de stocks associés ont été comptabilisés.
          </p>
        </div>
      )}

      {/* Existing Goods Receipts History */}
      {existingReceipts.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="font-heading text-lg font-bold text-slate-900">
            Historique des bons de réception générés ({existingReceipts.length})
          </h2>

          <div className="mt-4 divide-y divide-slate-100">
            {existingReceipts.map((r) => (
              <div key={r.id} className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900">{r.receiptNumber}</span>
                    <span className="ml-3 text-xs text-slate-500">
                      Reçu le {new Date(r.receivedAt).toLocaleDateString("fr-TN")} à{" "}
                      {new Date(r.receivedAt).toLocaleTimeString("fr-TN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700">
                    {(r.lines ?? []).reduce((sum, l) => sum + l.qtyReceived, 0)} unité(s)
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  {(r.lines ?? []).map((l) => (
                    <span
                      key={l.id}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                    >
                      + {l.qtyReceived} pcs @ {formatTnd(l.unitCostHtMillimes)} HT
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

