"use client";

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  recordAdjustmentAction,
  transferStockAction,
  updateVariantBarcodeAction,
  createLocationAction,
} from "./actions";

export interface InventoryItem {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  priceMillimes: number;
  avgCostMillimes: number;
  reorderLevel: number;
  reorderQty: number;
  locationId: string;
  locationName: string;
  stock: number;
}

export interface LocationItem {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  isOnlineDefault: boolean;
  isActive: boolean;
}

interface Props {
  items: InventoryItem[];
  locations: LocationItem[];
  tenantId: string;
  allowNegativeStock: boolean;
  locale: string;
}

export function InventoryClient({ items, locations, allowNegativeStock, locale }: Props) {
  const [selectedLocation, setSelectedLocation] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<{ text: string; error?: boolean } | null>(null);

  // Modals state
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [transferItem, setTransferItem] = useState<InventoryItem | null>(null);
  const [editConfigItem, setEditConfigItem] = useState<InventoryItem | null>(null);
  const [showNewLocationModal, setShowNewLocationModal] = useState(false);

  // Form states
  const [adjustQtyDelta, setAdjustQtyDelta] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustKind, setAdjustKind] = useState<"adjustment" | "loss" | "initial">("adjustment");

  const [transferToLocation, setTransferToLocation] = useState<string>("");
  const [transferQty, setTransferQty] = useState<number>(1);
  const [transferReason, setTransferReason] = useState("");

  const [configBarcode, setConfigBarcode] = useState("");
  const [configReorderLevel, setConfigReorderLevel] = useState(5);
  const [configReorderQty, setConfigReorderQty] = useState(10);
  const [configAvgCost, setConfigAvgCost] = useState(0);

  // Filter items
  const filtered = items.filter((item) => {
    if (selectedLocation !== "all" && item.locationId !== selectedLocation) return false;
    if (onlyLowStock && item.stock > item.reorderLevel) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = item.productName.toLowerCase().includes(q);
      const matchLabel = item.variantLabel.toLowerCase().includes(q);
      const matchSku = item.sku?.toLowerCase().includes(q) ?? false;
      const matchBarcode = item.barcode?.toLowerCase().includes(q) ?? false;
      return matchName || matchLabel || matchSku || matchBarcode;
    }
    return true;
  });

  // KPI calculations
  const totalStock = items.reduce((acc, i) => acc + i.stock, 0);
  const totalValuation = items.reduce((acc, i) => acc + i.stock * i.avgCostMillimes, 0);
  const lowStockCount = items.filter((i) => i.stock <= i.reorderLevel).length;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    if (adjustQtyDelta === 0) {
      setStatusMessage({ text: "La variation de quantité ne peut pas être 0.", error: true });
      return;
    }
    if (!adjustReason.trim()) {
      setStatusMessage({ text: "La raison est obligatoire.", error: true });
      return;
    }

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("variantId", adjustItem.variantId);
        fd.set("locationId", adjustItem.locationId);
        fd.set("qtyDelta", String(adjustQtyDelta));
        fd.set("reason", adjustReason.trim());
        fd.set("kind", adjustKind);

        await recordAdjustmentAction(fd);
        setAdjustItem(null);
        setAdjustQtyDelta(0);
        setAdjustReason("");
        setStatusMessage({ text: "Ajustement de stock enregistré avec succès." });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erreur lors de l'ajustement.";
        setStatusMessage({ text: msg, error: true });
      }
    });
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferItem) return;
    if (!transferToLocation) {
      setStatusMessage({ text: "Veuillez choisir un emplacement de destination.", error: true });
      return;
    }
    if (transferQty <= 0) {
      setStatusMessage({ text: "La quantité doit être positive.", error: true });
      return;
    }
    if (!transferReason.trim()) {
      setStatusMessage({ text: "La raison est obligatoire.", error: true });
      return;
    }

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("variantId", transferItem.variantId);
        fd.set("fromLocationId", transferItem.locationId);
        fd.set("toLocationId", transferToLocation);
        fd.set("qty", String(transferQty));
        fd.set("reason", transferReason.trim());

        await transferStockAction(fd);
        setTransferItem(null);
        setTransferQty(1);
        setTransferReason("");
        setStatusMessage({ text: "Transfert d'articles effectué avec succès." });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erreur lors du transfert.";
        setStatusMessage({ text: msg, error: true });
      }
    });
  };

  const handleConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editConfigItem) return;

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("variantId", editConfigItem.variantId);
        fd.set("barcode", configBarcode.trim());
        fd.set("reorderLevel", String(configReorderLevel));
        fd.set("reorderQty", String(configReorderQty));
        fd.set("avgCostMillimes", String(configAvgCost));

        await updateVariantBarcodeAction(fd);
        setEditConfigItem(null);
        setStatusMessage({ text: "Paramètres de la variante mis à jour." });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erreur lors de la mise à jour.";
        setStatusMessage({ text: msg, error: true });
      }
    });
  };

  const handleNewLocationSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await createLocationAction(fd);
        setShowNewLocationModal(false);
        setStatusMessage({ text: "Nouvel emplacement créé avec succès." });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erreur lors de la création.";
        setStatusMessage({ text: msg, error: true });
      }
    });
  };

  return (
    <>
    <div className="flex flex-col gap-6 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Gestion Logistique & ERP
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900 mt-0.5">
            Inventaire & Stock
          </h1>
        </div>

        {/* Action quick links */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/inventory/movements"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>📜</span>
            <span>Mouvements</span>
          </Link>
          <Link
            href="/admin/inventory/stocktake"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>📋</span>
            <span>Session d&apos;inventaire</span>
          </Link>
          <Link
            href="/admin/inventory/barcode-print"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>🏷️</span>
            <span>Étiquettes</span>
          </Link>
          <Link
            href="/admin/inventory/valuation"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>📊</span>
            <span>Marges & Valorisation</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowNewLocationModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 transition"
          >
            <span>+</span>
            <span>Nouvel Emplacement</span>
          </button>
        </div>
      </div>

      {/* Notification banner */}
      {statusMessage && (
        <div
          className={`flex items-center justify-between p-4 rounded-xl text-xs font-medium ${
            statusMessage.error
              ? "bg-rose-50 text-rose-700 border border-rose-200"
              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Stock Total Unités
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-slate-900">
            {totalStock}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Sur {locations.length} emplacement{locations.length > 1 ? "s" : ""}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Valorisation au Coût (PMP)
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-indigo-600">
            {formatMillimes(totalValuation, locale)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Coût moyen d&apos;acquisition
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Alertes Stock Faible
          </div>
          <div
            className={`mt-2 text-3xl font-heading font-extrabold ${
              lowStockCount > 0 ? "text-amber-600" : "text-emerald-600"
            }`}
          >
            {lowStockCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Articles ≤ seuil d&apos;alerte
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Stock Négatif
          </div>
          <div className="mt-2 text-xl font-heading font-bold text-slate-900">
            {allowNegativeStock ? (
              <span className="text-amber-600">Autorisé</span>
            ) : (
              <span className="text-emerald-600">Bloqué (Strict)</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Protection contre la survente
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Location buttons */}
          <button
            type="button"
            onClick={() => setSelectedLocation("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              selectedLocation === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Tous les emplacements
          </button>
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setSelectedLocation(loc.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                selectedLocation === loc.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>{loc.name}</span>
              {loc.isOnlineDefault && (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1 rounded">
                  Web
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Low stock toggle */}
          <button
            type="button"
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              onlyLowStock
                ? "bg-amber-50 text-amber-700 border-amber-300"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            ⚠️ Stock faible ({lowStockCount})
          </button>

          {/* Search box */}
          <input
            type="text"
            placeholder="Rechercher produit, SKU, code-barres..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary w-56 sm:w-64"
          />
        </div>
      </div>

      {/* Main Stock Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200/80">
            <tr>
              <th className="px-4 py-3.5">Article & Variante</th>
              <th className="px-4 py-3.5">SKU & Code-Barres</th>
              <th className="px-4 py-3.5">Emplacement</th>
              <th className="px-4 py-3.5 text-right">Stock</th>
              <th className="px-4 py-3.5 text-right">Seuil & Réappro</th>
              <th className="px-4 py-3.5 text-right">Coût Moyen (PMP)</th>
              <th className="px-4 py-3.5 text-right">Prix Vente</th>
              <th className="px-4 py-3.5 text-right">Marge Est.</th>
              <th className="px-4 py-3.5 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  Aucun article trouvé pour les critères sélectionnés.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isLow = item.stock <= item.reorderLevel;
                const marginMillimes = item.priceMillimes - item.avgCostMillimes;
                const marginPercent =
                  item.priceMillimes > 0
                    ? Math.round((marginMillimes / item.priceMillimes) * 100)
                    : 0;

                return (
                  <tr
                    key={`${item.variantId}-${item.locationId}`}
                    className={`hover:bg-slate-50/60 transition ${
                      isLow ? "bg-amber-50/20" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex flex-col">
                        <span className="font-semibold">{item.productName}</span>
                        {item.variantLabel && (
                          <span className="text-[11px] text-slate-400">
                            {item.variantLabel}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px]">
                      <div>{item.sku || "—"}</div>
                      {item.barcode ? (
                        <div className="text-slate-400 flex items-center gap-1">
                          <span>🏷️</span>
                          <span>{item.barcode}</span>
                        </div>
                      ) : (
                        <span className="text-slate-300 italic">Sans code-barres</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {item.locationName}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                          item.stock <= 0
                            ? "bg-rose-100 text-rose-800"
                            : isLow
                            ? "bg-amber-100 text-amber-800 animate-pulse"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {item.stock}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right text-slate-500">
                      <div>
                        Alerte: <span className="font-bold">{item.reorderLevel}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Commande: +{item.reorderQty}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right font-medium text-slate-700">
                      {formatMillimes(item.avgCostMillimes, locale)}
                    </td>

                    <td className="px-4 py-3 text-right font-medium text-slate-900">
                      {formatMillimes(item.priceMillimes, locale)}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div
                        className={`font-semibold ${
                          marginPercent < 15 ? "text-amber-600" : "text-emerald-600"
                        }`}
                      >
                        {marginPercent}%
                      </div>
                      <div className="text-[10px] text-slate-400">
                        +{formatMillimes(marginMillimes, locale)}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustItem(item);
                            setAdjustQtyDelta(0);
                            setAdjustReason("");
                            setAdjustKind("adjustment");
                          }}
                          className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                          title="Ajuster le stock"
                        >
                          Ajuster
                        </button>
                        {locations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferItem(item);
                              const otherLoc = locations.find((l) => l.id !== item.locationId);
                              setTransferToLocation(otherLoc?.id ?? "");
                              setTransferQty(1);
                              setTransferReason("");
                            }}
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                            title="Transférer vers un autre dépôt"
                          >
                            Transférer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditConfigItem(item);
                            setConfigBarcode(item.barcode ?? "");
                            setConfigReorderLevel(item.reorderLevel);
                            setConfigReorderQty(item.reorderQty);
                            setConfigAvgCost(item.avgCostMillimes);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                          title="Paramètres variante"
                        >
                          ⚙️
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {/* end main animate-fade-in wrapper — modals live outside so fixed inset-0 anchors to viewport */}
    </div>

      {/* MODAL: Ajustement de Stock */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 animate-fade-in">
            <h2 className="text-base font-bold text-slate-900">
              Ajustement de stock
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {adjustItem.productName} ({adjustItem.variantLabel || "Défaut"}) — {adjustItem.locationName}
            </p>

            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Type d&apos;ajustement
                </label>
                <select
                  value={adjustKind}
                  onChange={(e) => setAdjustKind(e.target.value as "adjustment" | "loss" | "initial")}
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                >
                  <option value="adjustment">Correction manuelle d&apos;écart (adjustment)</option>
                  <option value="loss">Perte / Vol / Casse (loss)</option>
                  <option value="initial">Initialisation (initial)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Variation de quantité (ex: +5 ou -3)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={adjustQtyDelta}
                    onChange={(e) => setAdjustQtyDelta(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                    placeholder="Ex: -2 ou 5"
                    required
                  />
                  <span className="text-slate-400 whitespace-nowrap">
                    Nouveau stock:{" "}
                    <strong className="text-slate-900">
                      {adjustItem.stock + adjustQtyDelta}
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Raison obligatoire <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ex: Casse lors du déballage, comptage périodique..."
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdjustItem(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {isPending ? "Enregistrement..." : "Confirmer l'ajustement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Transfert de Stock */}
      {transferItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <h2 className="text-base font-bold text-slate-900">
              Transfert inter-dépôts
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {transferItem.productName} ({transferItem.variantLabel || "Défaut"})
            </p>

            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Origine
                </label>
                <div className="p-2 rounded-xl bg-slate-100 font-medium text-slate-800">
                  {transferItem.locationName} (Stock disponible: {transferItem.stock})
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Destination
                </label>
                <select
                  value={transferToLocation}
                  onChange={(e) => setTransferToLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                >
                  {locations
                    .filter((l) => l.id !== transferItem.locationId)
                    .map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} {loc.isOnlineDefault ? "(Boutique Web)" : ""}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Quantité à transférer
                </label>
                <input
                  type="number"
                  min="1"
                  max={transferItem.stock}
                  value={transferQty}
                  onChange={(e) => setTransferQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motif du transfert <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Ex: Réapprovisionnement boutique physique..."
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTransferItem(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {isPending ? "Transfert en cours..." : "Effectuer le transfert"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Paramètres Variante (Code-barres & seuils) */}
      {editConfigItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <h2 className="text-base font-bold text-slate-900">
              Paramètres de gestion variante
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {editConfigItem.productName} ({editConfigItem.variantLabel || "Défaut"})
            </p>

            <form onSubmit={handleConfigSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Code-barres (EAN13 / UPC / Custom)
                </label>
                <input
                  type="text"
                  value={configBarcode}
                  onChange={(e) => setConfigBarcode(e.target.value)}
                  placeholder="Ex: 6191234567890"
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs font-mono focus:ring-2 focus:ring-primary"
                />
                <span className="text-[10px] text-slate-400">
                  Unique pour toute la boutique. Compatible douchettes et scan caméra.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Seuil d&apos;alerte (Reorder Level)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={configReorderLevel}
                    onChange={(e) => setConfigReorderLevel(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Qté réappro conseillée
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={configReorderQty}
                    onChange={(e) => setConfigReorderQty(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Coût Moyen Unitaire HT (PMP en millimes)
                </label>
                <input
                  type="number"
                  min="0"
                  value={configAvgCost}
                  onChange={(e) => setConfigAvgCost(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                />
                <span className="text-[10px] text-slate-400">
                  1 TND = 1000 millimes. Utilisé pour le calcul des marges réelles.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditConfigItem(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {isPending ? "Enregistrement..." : "Sauvegarder"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Nouvel Emplacement */}
      {showNewLocationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => setShowNewLocationModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-slate-900">
              Créer un nouvel emplacement
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Entrepôt, boutique physique, rayon spécifique...
            </p>

            <form onSubmit={handleNewLocationSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nom du lieu <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  placeholder="Ex: Dépôt Sfax, Boutique Ennasr..."
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Identifiant technique (slug) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="slug"
                  placeholder="Ex: depot-sfax"
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Adresse physique
                </label>
                <input
                  type="text"
                  name="address"
                  placeholder="Ex: Rue 14 Janvier, Sfax"
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isOnlineDefault"
                  name="isOnlineDefault"
                  value="true"
                  className="rounded text-primary focus:ring-primary"
                />
                <label htmlFor="isOnlineDefault" className="font-medium text-slate-700">
                  Définir comme dépôt principal en ligne (storefront)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewLocationModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {isPending ? "Création..." : "Créer l'emplacement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

