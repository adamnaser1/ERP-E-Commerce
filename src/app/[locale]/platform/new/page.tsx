"use client";
import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { createShopAction } from "../actions";

export default function NewShopPage() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ tenantId: string } | null>(null);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    ownerEmail: "",
    locale: "fr" as "fr" | "ar" | "en",
    currency: "TND",
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createShopAction(form);
      if (res.ok) {
        setResult({ tenantId: res.tenantId! });
      } else {
        const msgs: Record<string, string> = {
          validation: "Vérifiez les champs saisis (slug : minuscules et tirets uniquement).",
          slug_taken: "Ce slug est déjà pris par une autre boutique.",
          failed: "Erreur serveur. Réessayez.",
        };
        setError(msgs[res.error ?? "failed"] ?? "Erreur inconnue.");
      }
    });
  }

  if (result) {
    return (
      <div className="max-w-lg mx-auto space-y-6">
        <div className="rounded-xl border border-emerald-700 bg-emerald-900/30 p-6 text-center space-y-3">
          <svg className="mx-auto text-emerald-400" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" strokeLinecap="round" strokeLinejoin="round"/>
            <polyline points="22 4 12 14.01 9 11.01" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <h2 className="text-lg font-bold text-white">Boutique créée !</h2>
          <p className="text-sm text-neutral-300">
            La boutique <strong className="text-white">{form.name}</strong> a été créée avec succès.
          </p>
          <div className="flex gap-3 justify-center pt-2">
            <Link
              href={`/platform/shops/${result.tenantId}`}
              className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold uppercase tracking-widest text-black hover:bg-amber-300 transition"
            >
              Gérer la boutique
            </Link>
            <Link
              href="/platform"
              className="rounded-lg border border-neutral-700 px-4 py-2 text-xs font-semibold text-neutral-300 hover:border-neutral-500 hover:text-white transition"
            >
              Retour
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-8">
      <div>
        <Link
          href="/platform"
          className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          ← Retour aux boutiques
        </Link>
        <h1 className="mt-3 font-heading text-2xl font-bold text-white">Nouvelle boutique</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Crée un tenant, un propriétaire et les données de démarrage.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 space-y-5">
        {error && (
          <div className="rounded-lg border border-red-700 bg-red-900/30 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <Field label="Nom de la boutique" hint="Ex : Zen Tunisia">
          <input
            required
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Ma Boutique"
            className="input-dark"
          />
        </Field>

        <Field label="Slug (identifiant URL)" hint="minuscules, tirets uniquement — ex : zen-tunisia">
          <input
            required
            type="text"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            placeholder="ma-boutique"
            pattern="^[a-z0-9][a-z0-9\-]*[a-z0-9]$"
            className="input-dark font-mono"
          />
        </Field>

        <Field label="Email du propriétaire" hint="Un compte lui sera créé s'il n'existe pas">
          <input
            required
            type="email"
            value={form.ownerEmail}
            onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
            placeholder="owner@email.com"
            className="input-dark"
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Langue par défaut">
            <select
              value={form.locale}
              onChange={(e) => setForm({ ...form, locale: e.target.value as "fr" | "ar" | "en" })}
              className="input-dark"
            >
              <option value="fr">Français</option>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </Field>

          <Field label="Devise">
            <input
              type="text"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              maxLength={3}
              className="input-dark font-mono uppercase"
            />
          </Field>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-amber-400 py-3 text-xs font-bold uppercase tracking-widest text-black hover:bg-amber-300 transition-colors disabled:opacity-50"
        >
          {pending ? "Création en cours…" : "Créer la boutique"}
        </button>
      </form>

      <style>{`
        .input-dark {
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid rgb(64 64 64);
          background: rgb(23 23 23);
          padding: 0.625rem 0.875rem;
          font-size: 0.75rem;
          color: white;
          outline: none;
          transition: border-color 0.15s;
        }
        .input-dark:focus {
          border-color: rgb(251 191 36);
        }
        select.input-dark option {
          background: #171717;
        }
      `}</style>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-neutral-600">{hint}</p>}
    </div>
  );
}

