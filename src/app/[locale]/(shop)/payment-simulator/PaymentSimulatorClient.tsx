"use client";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { simulatePaymentAction } from "./actions";

export function PaymentSimulatorClient({
  orderId,
  provider,
  refStr,
  amountMillimes,
  tenantId,
}: {
  orderId: string;
  provider: string;
  refStr: string;
  amountMillimes: number;
  tenantId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [method, setMethod] = useState<"card" | "edinar">("card");

  function handleOutcome(outcome: "success" | "failed") {
    startTransition(async () => {
      await simulatePaymentAction({
        orderId,
        ref: refStr,
        outcome,
        tenantId,
      });

      if (outcome === "success") {
        router.push(`/payment-status?orderId=${orderId}&provider=${provider}`);
      } else {
        router.push(`/payment-status?orderId=${orderId}&provider=${provider}&status=failed`);
      }
    });
  }

  const amountDisplay = formatMillimes(amountMillimes, "fr", "TND");

  return (
    <div className="w-full rounded-3xl border border-blue-200/80 bg-white p-6 sm:p-8 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-white font-bold text-sm tracking-wider uppercase shadow-sm">
            {provider.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading font-bold text-base text-slate-900 capitalize">{provider}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                SANDBOX
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Passerelle de paiement sécurisée</p>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
            Total à régler
          </span>
          <span className="font-heading font-bold text-lg text-slate-900">{amountDisplay}</span>
        </div>
      </div>

      {/* Simulator Notice */}
      <div className="my-5 rounded-2xl border border-neutral-200 bg-neutral-50/80 p-4 text-xs text-neutral-800 space-y-1">
        <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[11px] text-neutral-900">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M10 2v7.31M14 9.3V1.99M8.5 2h7M14 9.3a6.5 6.5 0 1 1-4 0" />
            <path d="M5.52 16h12.96" />
          </svg>
          <span>Environnement de Test Interactif (Mode Simulation)</span>
        </div>
        <p className="text-neutral-600 text-[11px] leading-relaxed">
          Cette page reproduit fidèlement la passerelle bancaire {provider.toUpperCase()} pour valider votre tunnel de commande de bout en bout sans débit réel.
        </p>
      </div>

      {/* Payment Method Selector */}
      <div className="flex rounded-xl bg-slate-100 p-1 mb-5">
        <button
          type="button"
          onClick={() => setMethod("card")}
          className={`flex-1 rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            method === "card" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
          <span>Carte Bancaire (CIB / Visa / MC)</span>
        </button>
        <button
          type="button"
          onClick={() => setMethod("edinar")}
          className={`flex-1 rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            method === "edinar" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <polyline points="3 7 12 13 21 7" />
          </svg>
          <span>e-DINAR La Poste</span>
        </button>
      </div>

      {/* Card Form */}
      <div className="space-y-3.5 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Numéro de carte (Test Konnect)
          </label>
          <input
            readOnly
            value={method === "card" ? "4509 2111 1111 1119" : "6392 0000 1234 5678"}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs sm:text-sm text-slate-800"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Date d&apos;expiration
            </label>
            <input
              readOnly
              value="12/26"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs sm:text-sm text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Code CVC
            </label>
            <input
              readOnly
              value="748"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs sm:text-sm text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-6 flex flex-col gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => handleOutcome("success")}
          className="w-full rounded-2xl bg-black py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-neutral-800 transition active:scale-98 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <span className="size-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              <span>Traitement bancaire en cours…</span>
            </span>
          ) : (
            <span>Confirmer le paiement · {amountDisplay}</span>
          )}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={() => handleOutcome("failed")}
          className="w-full rounded-2xl border border-neutral-200 bg-white py-3 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 hover:text-black transition disabled:opacity-50"
        >
          Simuler un refus ou échec de paiement
        </button>
      </div>

      <div className="mt-4 flex items-center justify-center gap-1.5 text-center text-[10px] text-neutral-400">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <span>Connexion TLS 1.3 Sécurisée · Données cryptées de bout en bout</span>
      </div>
    </div>
  );
}

