"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { type ReorderSuggestion, type Supplier } from "@/lib/erp/purchasing";
import { type Location } from "@/lib/erp/inventory";
import { createPurchaseOrderAction } from "../actions";

interface Props {
  suggestions: ReorderSuggestion[];
  suppliers: Supplier[];
  locations: Location[];
}

export function ReorderSuggestionsClient({
  suggestions,
  suppliers,
  locations,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedLocationId, setSelectedLocationId] = useState(
    locations.find((l) => l.isOnlineDefault)?.id || locations[0]?.id || ""
  );
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  // Group suggestions by preferred supplier
  const grouped = new Map<string, ReorderSuggestion[]>();
  const unassigned: ReorderSuggestion[] = [];

  for (const s of suggestions) {
    if (s.preferredSupplierId) {
      if (!grouped.has(s.preferredSupplierId)) {
        grouped.set(s.preferredSupplierId, []);
      }
      grouped.get(s.preferredSupplierId)!.push(s);
    } else {
      unassigned.push(s);
    }
  }

  const handleCreateDraftPo = (supplierId: string, items: ReorderSuggestion[]) => {
    if (!selectedLocationId) {
      alert("Veuillez sélectionner un dépôt de réception.");
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      try {
        const po = await createPurchaseOrderAction({
          supplierId,
          locationId: selectedLocationId,
          notes: "Généré automatiquement par l'assistant de réapprovisionnement.",
          lines: items.map((item) => ({
            variantId: item.variantId,
            qtyOrdered: item.suggestedQty,
            unitCostHtMillimes: item.lastCostMillimes,
            taxRatePercent: 19.0,
          })),
        });

        setFeedback({
          type: "success",
          message: `Bon de commande ${po.purchaseOrder.orderNumber} créé avec succès en brouillon !`,
        });
        router.push("/admin/purchasing/orders");
      } catch (err: unknown) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Erreur lors de la création du bon de commande",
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
            Suggestions de Réapprovisionnement
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Articles dont le stock actuel est inférieur ou égal au seuil d&apos;alerte, groupés par fournisseur attitré.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Dépôt cible :
          </label>
          <select
            value={selectedLocationId}
            onChange={(e) => setSelectedLocationId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold focus:border-primary focus:outline-none"
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name} {loc.isOnlineDefault ? "(Boutique)" : ""}
              </option>
            ))}
          </select>
        </div>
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

      {suggestions.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-8 text-center text-emerald-900">
          <span className="text-3xl">✅</span>
          <p className="mt-2 font-heading text-lg font-bold">
            Tous les stocks sont au-dessus de leur seuil de réapprovisionnement.
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            Aucun article n&apos;est actuellement en rupture ou en stock critique.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(grouped.entries()).map(([suppId, items]) => {
            const supplier = suppliers.find((s) => s.id === suppId);
            const supplierName = supplier?.name || items[0]?.preferredSupplierName || "Fournisseur";
            const totalEstimatedHt = items.reduce(
              (sum, item) => sum + item.suggestedQty * item.lastCostMillimes,
              0
            );

            return (
              <div
                key={suppId}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
              >
                <div className="flex flex-col gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between bg-slate-50/50">
                  <div>
                    <h2 className="font-heading text-base font-bold text-slate-900">
                      {supplierName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {items.length} article(s) à réapprovisionner · Total estimé HT :{" "}
                      <strong className="text-slate-900">{formatTnd(totalEstimatedHt)}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleCreateDraftPo(suppId, items)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 disabled:opacity-50 transition active:scale-98"
                  >
                    <span>⚡</span>
                    <span>Créer le Bon de Commande (Brouillon)</span>
                  </button>
                </div>

                <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                  <thead className="bg-white text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Article</th>
                      <th className="px-5 py-3 text-center">Stock Actuel</th>
                      <th className="px-5 py-3 text-center">Seuil Alerte</th>
                      <th className="px-5 py-3 text-center">Qté Suggérée</th>
                      <th className="px-5 py-3 text-right">Dernier Coût HT</th>
                      <th className="px-5 py-3 text-right">Total Estimé HT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {items.map((item) => (
                      <tr key={item.variantId} className="hover:bg-slate-50/50 transition">
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-slate-900">{item.productName}</span>
                          {item.variantSku && (
                            <span className="ml-2 font-mono text-xs text-slate-400">
                              [{item.variantSku}]
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-center font-bold text-rose-600">
                          {item.currentStock}
                        </td>
                        <td className="px-5 py-3.5 text-center text-slate-600">{item.reorderLevel}</td>
                        <td className="px-5 py-3.5 text-center font-bold text-slate-900">
                          +{item.suggestedQty}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium">
                          {formatTnd(item.lastCostMillimes)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900">
                          {formatTnd(item.suggestedQty * item.lastCostMillimes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}

          {unassigned.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-xs">
              <div className="border-b border-amber-100 p-5 bg-amber-50/50">
                <h2 className="font-heading text-base font-bold text-amber-900">
                  Articles sans fournisseur attitré ({unassigned.length})
                </h2>
                <p className="text-xs text-amber-700">
                  Attribuez un fournisseur préféré dans le catalogue pour générer les commandes en 1 clic.
                </p>
              </div>

              <div className="divide-y divide-slate-100 p-4">
                {unassigned.map((item) => (
                  <div key={item.variantId} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <span className="font-semibold text-slate-900">{item.productName}</span>
                      <span className="ml-2 text-xs text-rose-600 font-bold">
                        Stock: {item.currentStock} (Seuil: {item.reorderLevel})
                      </span>
                    </div>
                    <Link
                      href="/admin/products"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Éditer le produit →
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

