"use client";
import React from "react";
import { TUNISIAN_DENOMINATIONS, type TunisianDenomination } from "@/lib/erp/pos-types";
import { formatMillimes } from "@/lib/money";

interface Props {
  counts: Record<string, number>;
  onChange: (counts: Record<string, number>, totalMillimes: number) => void;
}

export function DenominationCounter({ counts, onChange }: Props) {
  const calculateTotal = (c: Record<string, number>) => {
    return TUNISIAN_DENOMINATIONS.reduce((sum, d) => {
      const qty = c[d.label] || 0;
      return sum + qty * d.valueMillimes;
    }, 0);
  };

  const handleQtyChange = (denom: TunisianDenomination, delta: number) => {
    const current = counts[denom.label] || 0;
    const next = Math.max(0, current + delta);
    const updated = { ...counts, [denom.label]: next };
    onChange(updated, calculateTotal(updated));
  };

  const handleDirectInput = (denom: TunisianDenomination, value: string) => {
    const parsed = parseInt(value, 10);
    const next = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    const updated = { ...counts, [denom.label]: next };
    onChange(updated, calculateTotal(updated));
  };

  const total = calculateTotal(counts);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-sm">
        <div>
          <span className="text-xs uppercase tracking-wider text-slate-400">Total Compté (TND)</span>
          <div className="text-2xl font-extrabold tracking-tight text-emerald-400 font-mono">
            {formatMillimes(total, "fr", "TND")}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange({}, 0)}
          className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700 transition"
        >
          Remettre à zéro
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
        {TUNISIAN_DENOMINATIONS.map((d) => {
          const qty = counts[d.label] || 0;
          const subtotal = qty * d.valueMillimes;

          return (
            <div
              key={d.label}
              className={`flex items-center justify-between rounded-xl border p-2.5 transition ${
                qty > 0 ? "border-primary/40 bg-primary/5" : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    d.type === "bill"
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-slate-100 text-slate-700 border border-slate-300 rounded-full"
                  }`}
                >
                  {d.type === "bill" ? "💵" : "🪙"}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-800">{d.label}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {formatMillimes(subtotal, "fr", "TND")}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQtyChange(d, -1)}
                  disabled={qty <= 0}
                  className="flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-700 shadow-2xs hover:bg-slate-100 disabled:opacity-30 active:scale-95"
                >
                  −
                </button>
                <input
                  type="number"
                  min="0"
                  value={qty === 0 ? "" : qty}
                  placeholder="0"
                  onChange={(e) => handleDirectInput(d, e.target.value)}
                  className="w-12 rounded-lg border border-slate-200 bg-white py-1 text-center text-xs font-bold text-slate-900 focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleQtyChange(d, 1)}
                  className="flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-700 shadow-2xs hover:bg-slate-100 active:scale-95"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => handleQtyChange(d, 5)}
                  className="hidden sm:flex px-1.5 py-1 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600 hover:bg-slate-100 active:scale-95"
                >
                  +5
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

