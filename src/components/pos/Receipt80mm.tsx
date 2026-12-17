"use client";
import React, { useRef } from "react";
import { formatMillimes } from "@/lib/money";

export interface ReceiptLineItem {
  productTitle: string;
  variantLabel: string;
  qty: number;
  unitPriceMillimes: number;
  totalMillimes: number;
}

export interface ReceiptPayment {
  method: string;
  amountMillimes: number;
  reference?: string;
}

export interface ReceiptProps {
  storeName: string;
  storeTaxId?: string;
  storePhone?: string;
  storeAddress?: string;
  receiptNumber: string;
  orderNumber: string;
  date: string;
  cashierName?: string;
  customerName?: string;
  customerPhone?: string;
  items: ReceiptLineItem[];
  subtotalHtMillimes: number;
  taxMillimes: number;
  discountMillimes?: number;
  totalTtcMillimes: number;
  payments: ReceiptPayment[];
  changeDueMillimes?: number;
}

export function Receipt80mm({
  storeName,
  storeTaxId,
  storePhone,
  storeAddress,
  receiptNumber,
  orderNumber,
  date,
  cashierName = "Caisse",
  customerName,
  customerPhone,
  items,
  subtotalHtMillimes,
  taxMillimes,
  discountMillimes = 0,
  totalTtcMillimes,
  payments,
  changeDueMillimes = 0,
}: ReceiptProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    window.print();
  };

  const money = (m: number) => formatMillimes(m, "fr", "TND");

  return (
    <div className="flex flex-col items-center">
      {/* Print Trigger Button */}
      <div className="mb-4 flex gap-2 no-print">
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md transition hover:bg-slate-800 active:scale-95 cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="6 9 6 2 18 2 18 9" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          Imprimer Ticket (80 mm)
        </button>
      </div>

      {/* 80mm Thermal Receipt Canvas */}
      <div
        ref={receiptRef}
        className="w-[80mm] max-w-[80mm] bg-white p-4 font-mono text-[11px] leading-tight text-black shadow-lg border border-slate-200 print:m-0 print:border-none print:p-1 print:shadow-none"
      >
        {/* Store Header */}
        <div className="text-center pb-2 border-b border-dashed border-black">
          <h2 className="text-sm font-bold tracking-wider uppercase">{storeName}</h2>
          {storeAddress && <p className="text-[10px] text-slate-700 mt-0.5">{storeAddress}</p>}
          {storePhone && <p className="text-[10px] text-slate-700">Tél: {storePhone}</p>}
          {storeTaxId && <p className="text-[10px] text-slate-700">M.F: {storeTaxId}</p>}
        </div>

        {/* Ticket Metadata */}
        <div className="py-2 border-b border-dashed border-black text-[10px]">
          <div className="flex justify-between font-bold">
            <span>TICKET: {receiptNumber}</span>
            <span>{date}</span>
          </div>
          <div className="flex justify-between text-slate-600 mt-0.5">
            <span>Réf: {orderNumber}</span>
            <span>Caisse: {cashierName}</span>
          </div>
          {customerName && customerName !== "Client Comptoir" && (
            <div className="mt-1 text-slate-800 font-semibold">
              Client: {customerName} {customerPhone ? `(${customerPhone})` : ""}
            </div>
          )}
        </div>

        {/* Line Items Table */}
        <div className="py-2 border-b border-dashed border-black">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-black text-[10px]">
                <th className="pb-1">Article</th>
                <th className="pb-1 text-center">Qté</th>
                <th className="pb-1 text-right">P.U</th>
                <th className="pb-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dotted divide-slate-300">
              {items.map((item, idx) => (
                <tr key={idx} className="align-top">
                  <td className="py-1 pr-1">
                    <div className="font-semibold">{item.productTitle}</div>
                    {item.variantLabel && item.variantLabel !== "Standard" && (
                      <div className="text-[9px] text-slate-600">{item.variantLabel}</div>
                    )}
                  </td>
                  <td className="py-1 text-center font-bold">{item.qty}</td>
                  <td className="py-1 text-right whitespace-nowrap">{money(item.unitPriceMillimes)}</td>
                  <td className="py-1 text-right font-bold whitespace-nowrap">{money(item.totalMillimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Tax Summary */}
        <div className="py-2 border-b border-dashed border-black space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span>Total Brut HT:</span>
            <span>{money(subtotalHtMillimes)}</span>
          </div>
          <div className="flex justify-between">
            <span>Dont TVA (19%):</span>
            <span>{money(taxMillimes)}</span>
          </div>
          {discountMillimes > 0 && (
            <div className="flex justify-between text-rose-700 font-bold">
              <span>Remise accordée:</span>
              <span>−{money(discountMillimes)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold border-t border-black pt-1 mt-1">
            <span>TOTAL TTC:</span>
            <span>{money(totalTtcMillimes)}</span>
          </div>
        </div>

        {/* Payments & Change */}
        <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[10px]">
          <p className="font-bold uppercase text-[9px] text-slate-700 mb-1">Règlement(s) :</p>
          {payments.map((p, idx) => {
            const methodLabel =
              p.method === "cash"
                ? "Espèces"
                : p.method === "card"
                ? "Carte TPE"
                : p.method === "check"
                ? "Chèque"
                : p.method === "credit"
                ? "Crédit Client (Ájel)"
                : p.method;
            return (
              <div key={idx} className="flex justify-between">
                <span>
                  {methodLabel} {p.reference ? `(${p.reference})` : ""}:
                </span>
                <span className="font-semibold">{money(p.amountMillimes)}</span>
              </div>
            );
          })}
          {changeDueMillimes > 0 && (
            <div className="flex justify-between font-bold border-t border-dotted border-slate-400 pt-1 mt-1">
              <span>Rendu monnaie:</span>
              <span>{money(changeDueMillimes)}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 text-center text-[10px] space-y-1">
          <p className="font-semibold">Merci de votre visite et à bientôt !</p>
          <p className="text-[9px] text-slate-500">Les articles soldés ne sont ni repris ni échangés.</p>
          <div className="pt-1 flex justify-center text-[8px] text-slate-400">
            <span>✦ Système Caisse Tactile certifié ✦</span>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .no-print {
            display: none !important;
          }
          [data-receipt="true"],
          [data-receipt="true"] * {
            visibility: visible;
          }
        }
      `}</style>
    </div>
  );
}

