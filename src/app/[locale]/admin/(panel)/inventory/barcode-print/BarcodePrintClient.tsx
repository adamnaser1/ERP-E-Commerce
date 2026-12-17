"use client";

import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { generateBarcodeSvg } from "@/lib/erp/barcode";

export interface PrintableVariant {
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  priceMillimes: number;
}

interface Props {
  shopName: string;
  variants: PrintableVariant[];
  locale: string;
}

export function BarcodePrintClient({ shopName, variants, locale }: Props) {
  const [selectedIds, setSelectedIds] = useState<Record<string, number>>(() => {
    // Default select first 10 variants with 1 label each
    const init: Record<string, number> = {};
    for (const v of variants.slice(0, 10)) {
      init[v.variantId] = 1;
    }
    return init;
  });

  const [search, setSearch] = useState("");
  const [labelSize, setLabelSize] = useState<"standard" | "compact" | "a4">("standard");

  const filtered = variants.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      v.productName.toLowerCase().includes(q) ||
      v.variantLabel.toLowerCase().includes(q) ||
      (v.barcode && v.barcode.toLowerCase().includes(q)) ||
      (v.sku && v.sku.toLowerCase().includes(q))
    );
  });

  const handleToggleSelectAll = (checked: boolean) => {
    if (checked) {
      const all: Record<string, number> = {};
      for (const v of filtered) all[v.variantId] = 1;
      setSelectedIds(all);
    } else {
      setSelectedIds({});
    }
  };

  const handleCountChange = (variantId: string, count: number) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (count <= 0) {
        delete next[variantId];
      } else {
        next[variantId] = count;
      }
      return next;
    });
  };

  // Build printable labels array
  const labelsToPrint: { variant: PrintableVariant; svg: string }[] = [];
  for (const v of variants) {
    const qty = selectedIds[v.variantId] || 0;
    if (qty > 0) {
      const code = v.barcode || v.sku || v.variantId.slice(0, 8);
      const barcodeRes = generateBarcodeSvg(code, { height: 35, moduleWidth: 1.2 });
      const svg = barcodeRes?.svg ?? "";
      for (let i = 0; i < qty; i++) {
        labelsToPrint.push({ variant: v, svg });
      }
    }
  }

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      {/* Header (hidden in print) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition">
              ← Retour à l&apos;inventaire
            </Link>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900">
            Impression d&apos;Étiquettes Code-Barres
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Générez et imprimez des étiquettes code-barres pour vos rayons et emballages.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={labelSize}
            onChange={(e) => setLabelSize(e.target.value as "standard" | "compact" | "a4")}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-2xs focus:ring-2 focus:ring-primary"
          >
            <option value="standard">Thermique Standard (50 × 30 mm)</option>
            <option value="compact">Thermique Compact (38 × 25 mm)</option>
            <option value="a4">Planche A4 (3 colonnes × 8 lignes)</option>
          </select>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={labelsToPrint.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition disabled:opacity-50"
          >
            <span>🖨️</span>
            <span>Imprimer ({labelsToPrint.length} étiquettes)</span>
          </button>
        </div>
      </div>

      {/* Selector Section (hidden in print) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs print:hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                onChange={(e) => handleToggleSelectAll(e.target.checked)}
                className="rounded text-primary focus:ring-primary"
              />
              <span>Tout sélectionner / désélectionner</span>
            </label>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500">
              {labelsToPrint.length} étiquette(s) à imprimer au total
            </span>
          </div>

          <input
            type="text"
            placeholder="Filtrer par nom, SKU ou code-barres..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary w-64"
          />
        </div>

        {/* Variants Selection Grid */}
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
          {filtered.map((v) => {
            const count = selectedIds[v.variantId] || 0;
            return (
              <div
                key={v.variantId}
                className="flex items-center justify-between py-2 px-1 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={count > 0}
                    onChange={(e) => handleCountChange(v.variantId, e.target.checked ? 1 : 0)}
                    className="rounded text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="font-semibold text-slate-900">{v.productName}</span>
                    {v.variantLabel && (
                      <span className="text-slate-500 ml-1.5">({v.variantLabel})</span>
                    )}
                    <span className="text-slate-400 font-mono text-[11px] ml-2">
                      [{v.barcode || v.sku || "Sans code"}]
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-semibold text-slate-800">
                    {formatMillimes(v.priceMillimes, locale)}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400">Nb :</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={count}
                      onChange={(e) => handleCountChange(v.variantId, Number(e.target.value))}
                      className="w-14 rounded-lg border border-slate-200 py-1 text-center font-mono font-bold text-xs"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Printable Sheet View */}
      <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200/80 shadow-inner print:p-0 print:bg-white print:border-none print:shadow-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 print:hidden">
          Aperçu avant impression ({labelsToPrint.length} étiquettes) :
        </h2>

        {labelsToPrint.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-xs print:hidden">
            Aucune étiquette sélectionnée pour l&apos;impression.
          </div>
        ) : (
          <div
            className={`grid gap-3 justify-center ${
              labelSize === "a4"
                ? "grid-cols-3 print:grid-cols-3 gap-2"
                : labelSize === "compact"
                ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-6 print:grid-cols-4 gap-2"
                : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 gap-3"
            }`}
          >
            {labelsToPrint.map((item, idx) => {
              const code = item.variant.barcode || item.variant.sku || item.variant.variantId.slice(0, 8);
              return (
                <div
                  key={`${item.variant.variantId}-${idx}`}
                  className="bg-white p-3 rounded-xl border border-slate-300 shadow-xs flex flex-col items-center justify-between text-center print:border-slate-400 print:shadow-none print:rounded-none break-inside-avoid"
                  style={{
                    minHeight: labelSize === "compact" ? "100px" : "130px",
                    maxWidth: labelSize === "compact" ? "180px" : "240px",
                  }}
                >
                  {/* Shop & Product Name */}
                  <div className="w-full">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 truncate">
                      {shopName}
                    </div>
                    <div className="text-xs font-bold text-slate-900 leading-tight truncate mt-0.5">
                      {item.variant.productName}
                    </div>
                    {item.variant.variantLabel && (
                      <div className="text-[10px] text-slate-500 truncate">
                        {item.variant.variantLabel}
                      </div>
                    )}
                  </div>

                  {/* Barcode Vector SVG */}
                  <div
                    className="my-1.5 flex justify-center w-full overflow-hidden"
                    dangerouslySetInnerHTML={{ __html: item.svg }}
                  />

                  {/* Numeric code & Price */}
                  <div className="w-full flex items-center justify-between border-t border-slate-100 pt-1 text-[10px]">
                    <span className="font-mono text-slate-600 font-medium tracking-wider">
                      {code}
                    </span>
                    <span className="font-bold text-slate-900 text-xs">
                      {formatMillimes(item.variant.priceMillimes, locale)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

