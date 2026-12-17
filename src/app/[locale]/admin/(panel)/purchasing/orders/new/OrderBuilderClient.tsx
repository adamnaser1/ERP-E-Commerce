"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { type Supplier } from "@/lib/erp/purchasing";
import { type Location } from "@/lib/erp/inventory";
import { createPurchaseOrderAction } from "../../actions";

interface VariantOption {
  id: string;
  sku: string | null;
  barcode: string | null;
  productName: string;
  defaultCostMillimes: number;
}

interface Props {
  suppliers: Supplier[];
  locations: Location[];
  variants: VariantOption[];
}

interface OrderLineState {
  variantId: string;
  variantSku: string | null;
  productName: string;
  qtyOrdered: number;
  unitCostHtDinars: number;
  taxRatePercent: number;
}

export function OrderBuilderClient({ suppliers, locations, variants }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [locationId, setLocationId] = useState(
    locations.find((l) => l.isOnlineDefault)?.id || locations[0]?.id || ""
  );
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");

  const [lines, setLines] = useState<OrderLineState[]>([]);
  const [variantSearch, setVariantSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filtered variants for autocomplete
  const matchedVariants = variants.filter(
    (v) =>
      v.productName.toLowerCase().includes(variantSearch.toLowerCase()) ||
      (v.sku && v.sku.toLowerCase().includes(variantSearch.toLowerCase())) ||
      (v.barcode && v.barcode.includes(variantSearch))
  );

  const handleAddLine = (variant: VariantOption) => {
    // If already in lines, increment qty
    const existingIndex = lines.findIndex((l) => l.variantId === variant.id);
    if (existingIndex >= 0) {
      setLines((prev) => {
        const copy = [...prev];
        copy[existingIndex].qtyOrdered += 1;
        return copy;
      });
    } else {
      setLines((prev) => [
        ...prev,
        {
          variantId: variant.id,
          variantSku: variant.sku,
          productName: variant.productName,
          qtyOrdered: 1,
          unitCostHtDinars: variant.defaultCostMillimes / 1000,
          taxRatePercent: 19.0,
        },
      ]);
    }
    setVariantSearch("");
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateLine = (
    idx: number,
    field: keyof OrderLineState,
    value: string | number
  ) => {
    setLines((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  // Calculations
  const subtotalHtDinars = lines.reduce(
    (sum, l) => sum + l.qtyOrdered * l.unitCostHtDinars,
    0
  );
  const totalTaxDinars = lines.reduce(
    (sum, l) => sum + (l.qtyOrdered * l.unitCostHtDinars * l.taxRatePercent) / 100,
    0
  );
  const totalTtcDinars = subtotalHtDinars + totalTaxDinars;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setErrorMsg("Veuillez sélectionner un fournisseur.");
      return;
    }
    if (!locationId) {
      setErrorMsg("Veuillez sélectionner un lieu de livraison / dépôt.");
      return;
    }
    if (lines.length === 0) {
      setErrorMsg("Veuillez ajouter au moins un produit au bon de commande.");
      return;
    }

    setErrorMsg(null);
    startTransition(async () => {
      try {
        await createPurchaseOrderAction({
          supplierId,
          locationId,
          expectedDate: expectedDate || undefined,
          notes: notes || undefined,
          lines: lines.map((l) => ({
            variantId: l.variantId,
            qtyOrdered: Number(l.qtyOrdered),
            unitCostHtMillimes: Math.round(Number(l.unitCostHtDinars) * 1000),
            taxRatePercent: Number(l.taxRatePercent),
          })),
        });
        router.push("/admin/purchasing/orders");
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : "Erreur lors de la création");
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/admin/purchasing/orders"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            ← Retour aux bons de commande
          </Link>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Nouveau Bon de Commande
          </h1>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Order Details Header */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Fournisseur *
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            >
              <option value="">Sélectionner un fournisseur...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.contactName ? `(${s.contactName})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Dépôt de réception *
            </label>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} {loc.isOnlineDefault ? "(Boutique en ligne)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Date de livraison prévue
            </label>
            <input
              type="date"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Product Search & Line Items */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="font-heading text-lg font-bold text-slate-900">Articles à commander</h2>
          <p className="mt-1 text-xs text-slate-500">
            Recherchez un article par nom, SKU ou scannez son code-barres.
          </p>

          <div className="relative mt-3">
            <input
              type="text"
              value={variantSearch}
              onChange={(e) => setVariantSearch(e.target.value)}
              placeholder="🔍 Scanner un code-barres ou taper le nom de l'article..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none shadow-2xs"
            />

            {variantSearch.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                {matchedVariants.length === 0 ? (
                  <div className="p-3 text-center text-xs text-slate-500">
                    Aucun article trouvé pour cette recherche.
                  </div>
                ) : (
                  matchedVariants.slice(0, 10).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleAddLine(v)}
                      className="flex w-full items-center justify-between border-b border-slate-50 px-4 py-2.5 text-left text-sm hover:bg-slate-50 transition"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{v.productName}</span>
                        {v.sku && <span className="ml-2 font-mono text-xs text-slate-500">[{v.sku}]</span>}
                        {v.barcode && <span className="ml-2 font-mono text-xs text-slate-400">({v.barcode})</span>}
                      </div>
                      <span className="text-xs font-bold text-slate-700">
                        Coût : {(v.defaultCostMillimes / 1000).toFixed(3)} TND
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Lines Table */}
          <div className="mt-6 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3 w-28">Quantité</th>
                  <th className="px-4 py-3 w-36">Prix Unit. HT (TND)</th>
                  <th className="px-4 py-3 w-28">TVA (%)</th>
                  <th className="px-4 py-3 text-right">Total HT</th>
                  <th className="px-4 py-3 text-right">Total TTC</th>
                  <th className="px-4 py-3 text-center w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-400">
                      Aucun article sélectionné. Utilisez la barre ci-dessus pour ajouter des produits.
                    </td>
                  </tr>
                ) : (
                  lines.map((line, idx) => {
                    const lineHt = line.qtyOrdered * line.unitCostHtDinars;
                    const lineTtc = lineHt * (1 + line.taxRatePercent / 100);

                    return (
                      <tr key={line.variantId}>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-900">{line.productName}</span>
                          {line.variantSku && (
                            <div className="font-mono text-xs text-slate-400">{line.variantSku}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={1}
                            value={line.qtyOrdered}
                            onChange={(e) =>
                              handleUpdateLine(idx, "qtyOrdered", Math.max(1, parseInt(e.target.value) || 1))
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-sm font-semibold"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            step="0.001"
                            min={0}
                            value={line.unitCostHtDinars}
                            onChange={(e) =>
                              handleUpdateLine(idx, "unitCostHtDinars", parseFloat(e.target.value) || 0)
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-sm font-semibold"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            step="1"
                            min={0}
                            max={100}
                            value={line.taxRatePercent}
                            onChange={(e) =>
                              handleUpdateLine(idx, "taxRatePercent", parseFloat(e.target.value) || 0)
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-sm text-center"
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{lineHt.toFixed(3)} TND</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {lineTtc.toFixed(3)} TND
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="text-slate-400 hover:text-rose-600 transition"
                            title="Supprimer la ligne"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          {lines.length > 0 && (
            <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
              <div className="w-full max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Sous-total HT :</span>
                  <span className="font-semibold">{subtotalHtDinars.toFixed(3)} TND</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total TVA :</span>
                  <span className="font-semibold">{totalTaxDinars.toFixed(3)} TND</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Total TTC :</span>
                  <span className="text-primary">{totalTtcDinars.toFixed(3)} TND</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Notes & Submit */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
            Remarques / Instructions de livraison
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="ex: Livraison par transporteur avant midi, emballage carton renforcé..."
            className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
          />

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Link
              href="/admin/purchasing/orders"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </Link>
            <button
              type="submit"
              disabled={isPending || lines.length === 0}
              className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 disabled:opacity-50"
            >
              {isPending ? "Création du bon de commande…" : "Valider le Bon de Commande"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

