"use client";
import { useState, useTransition } from "react";
import {
  savePaymentProviderAction,
  testPaymentProviderAction,
  type ProviderStatusInfo,
  type PaymentProviderName,
} from "./paymentActions";

const PROVIDER_METADATA: Record<
  PaymentProviderName,
  {
    name: string;
    subtitle: string;
    key1Label: string;
    key1Placeholder: string;
    key2Label: string;
    key2Placeholder: string;
    hint: string;
  }
> = {
  konnect: {
    name: "Konnect",
    subtitle: "Cartes bancaires (CIB/Visa/Mastercard), e-DINAR & Wallet Konnect",
    key1Label: "Clé API (x-api-key)",
    key1Placeholder: "Ex: 663f... ou 'demo' pour tester",
    key2Label: "Wallet ID (ID du Portefeuille Récepteur)",
    key2Placeholder: "Ex: 663f... ou 'demo'",
    hint: "Obtenez vos clés sur console.konnect.network. En mode Sandbox, tapez 'demo' pour le simulateur.",
  },
  flouci: {
    name: "Flouci",
    subtitle: "Paiement mobile Flouci, QR Code bancaire et cartes",
    key1Label: "App Token (Public Key)",
    key1Placeholder: "Ex: f8c3... ou 'demo' pour tester",
    key2Label: "App Secret (Clé secrète)",
    key2Placeholder: "Ex: sec_... ou 'demo'",
    hint: "Générez vos identifiants sur developers.flouci.com. Tapez 'demo' pour simuler en Sandbox.",
  },
  paymee: {
    name: "Paymee",
    subtitle: "Cartes bancaires CIB, Visa, Mastercard via Paymee Tunisie",
    key1Label: "API Key (Clé secrète marchand)",
    key1Placeholder: "Ex: pk_... ou 'demo' pour tester",
    key2Label: "Vendor ID (Numéro marchand)",
    key2Placeholder: "Ex: 1234 ou 'demo'",
    hint: "Identifiants disponibles sur sandbox.paymee.tn ou app.paymee.tn.",
  },
};

function ProviderCard({ initial }: { initial: ProviderStatusInfo }) {
  const [pending, startTransition] = useTransition();
  const [testing, startTest] = useTransition();

  const [enabled, setEnabled] = useState(initial.enabled);
  const [mode, setMode] = useState<"sandbox" | "live">(initial.mode);
  const [key1, setKey1] = useState("");
  const [key2, setKey2] = useState("");
  const [timeout, setTimeoutVal] = useState(initial.paymentTimeout);

  const [hasCreds, setHasCreds] = useState(initial.hasCredentials);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const meta = PROVIDER_METADATA[initial.provider];

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    setTestMsg(null);

    startTransition(async () => {
      const res = await savePaymentProviderAction({
        provider: initial.provider,
        enabled,
        mode,
        apiKey: key1 || undefined,
        walletId: key2 || undefined,
        paymentTimeout: timeout,
      });

      if (res.ok) {
        setStatusMsg({ ok: true, text: "Configuration enregistrée avec succès ✓" });
        if (key1 && key2) setHasCreds(true);
        setKey1("");
        setKey2("");
      } else {
        setStatusMsg({
          ok: false,
          text:
            "error" in res && res.error === "validation"
              ? "Veuillez vérifier les champs saisis."
              : "Échec de l'enregistrement.",
        });
      }
    });
  }

  function handleTest() {
    setTestMsg(null);
    startTest(async () => {
      const res = await testPaymentProviderAction(initial.provider);
      setTestMsg({ ok: res.ok, text: res.message });
    });
  }

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 transition-all ${
        enabled
          ? "border-slate-900/40 bg-white shadow-xs"
          : "border-slate-200/80 bg-slate-50/50"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white tracking-widest uppercase">
            {initial.provider.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-heading text-base font-bold text-slate-900">{meta.name}</h3>
              {hasCreds ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                  Configuré ✓
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  Non configuré
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{meta.subtitle}</p>
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer self-start sm:self-auto">
          <span className="text-xs font-semibold text-slate-600">
            {enabled ? "Actif pour les clients" : "Désactivé"}
          </span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="size-5 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
          />
        </label>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Environnement
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "sandbox" | "live")}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="sandbox">Sandbox (Mode test)</option>
              <option value="live">Live (Paiements réels)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Délai d&apos;expiration (minutes)
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={timeout}
              onChange={(e) => setTimeoutVal(Number(e.target.value) || 30)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {meta.key1Label}
            </label>
            <input
              type="password"
              placeholder={hasCreds ? "•••••••••••••••• (Conservé sécurisé)" : meta.key1Placeholder}
              value={key1}
              onChange={(e) => setKey1(e.target.value)}
              autoComplete="off"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-800 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {meta.key2Label}
            </label>
            <input
              type="password"
              placeholder={hasCreds ? "•••••••••••••••• (Conservé)" : meta.key2Placeholder}
              value={key2}
              onChange={(e) => setKey2(e.target.value)}
              autoComplete="off"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-mono text-slate-800 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          {meta.hint} Chiffré en AES-256-GCM.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {pending ? "Enregistrement…" : "Enregistrer"}
          </button>

          {hasCreds && (
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              {testing ? "Test en cours…" : "Tester la connexion"}
            </button>
          )}
        </div>

        {statusMsg && (
          <p
            className={`rounded-xl p-3 text-xs font-medium ${
              statusMsg.ok
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {statusMsg.text}
          </p>
        )}

        {testMsg && (
          <p
            className={`rounded-xl p-3 text-xs font-medium ${
              testMsg.ok
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {testMsg.text}
          </p>
        )}
      </form>
    </div>
  );
}

export function PaymentProviders({ initialProviders }: { initialProviders: ProviderStatusInfo[] }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-lg font-bold text-slate-900">
          Passerelles de Paiement Tunisiennes
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Activez et configurez Konnect, Flouci ou Paymee pour permettre le règlement sécurisé par cartes bancaires (CIB/Visa/Mastercard) et mobile wallet.
        </p>
      </div>

      <div className="grid gap-4">
        {initialProviders.map((p) => (
          <ProviderCard key={p.provider} initial={p} />
        ))}
      </div>
    </div>
  );
}
