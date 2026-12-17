"use client";
import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import {
  toggleShopStatusAction,
  upsertFeatureFlagAction,
  addDomainAction,
  verifyDomainAction,
  removeDomainAction,
} from "../../actions";

type Tenant = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  default_locale: string;
  locales: string[];
  currency: string;
  created_at: string;
  email?: string | null;
  ownerEmail: string;
};

type Feature = { feature: string; enabled: boolean; expires_at: string | null };
type Domain = {
  id: string;
  domain: string;
  is_verified: boolean;
  verification_token: string;
  created_at: string;
};

const ALL_FEATURES: { key: string; label: string }[] = [
  { key: "analytics", label: "Analytics" },
  { key: "ai_chatbot", label: "AI Chatbot" },
  { key: "ai_reports", label: "AI Reports" },
  { key: "pos", label: "Point of Sale (POS)" },
  { key: "erp_inventory", label: "ERP — Inventaire" },
  { key: "erp_purchasing", label: "ERP — Achats" },
  { key: "erp_finance", label: "ERP — Finance" },
  { key: "erp_accounting", label: "ERP — Comptabilité" },
  { key: "crm_marketing", label: "CRM & Marketing" },
  { key: "hr", label: "RH & Paie" },
];

export function ManageShopClient({
  tenant: initialTenant,
  features: initialFeatures,
  domains: initialDomains,
}: {
  tenant: Tenant;
  features: Feature[];
  domains: Domain[];
}) {
  const [tenant, setTenant] = useState(initialTenant);
  const [features, setFeatures] = useState(initialFeatures);
  const [domains, setDomains] = useState(initialDomains);
  const [newDomain, setNewDomain] = useState("");
  const [verifyToken, setVerifyToken] = useState<{ domain: string; token: string } | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function flash(type: "ok" | "err", text: string) {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  }

  // ── Status toggle ────────────────────────────────────────────────────────────
  function handleToggleStatus() {
    start(async () => {
      const next = !tenant.is_active;
      const res = await toggleShopStatusAction(tenant.id, next);
      if (res.ok) {
        setTenant((t) => ({ ...t, is_active: next }));
        flash("ok", next ? "Boutique activée." : "Boutique suspendue.");
      } else {
        flash("err", "Échec du changement de statut.");
      }
    });
  }

  // ── Feature flags ─────────────────────────────────────────────────────────────
  function handleToggleFeature(feature: string, enabled: boolean) {
    start(async () => {
      const res = await upsertFeatureFlagAction({ tenantId: tenant.id, feature, enabled, expiresAt: null });
      if (res.ok) {
        setFeatures((prev) => {
          const exists = prev.find((f) => f.feature === feature);
          if (exists) return prev.map((f) => f.feature === feature ? { ...f, enabled } : f);
          return [...prev, { feature, enabled, expires_at: null }];
        });
        flash("ok", `Flag "${feature}" ${enabled ? "activé" : "désactivé"}.`);
      } else {
        flash("err", "Échec de la mise à jour du flag.");
      }
    });
  }

  // ── Domains ───────────────────────────────────────────────────────────────────
  function handleAddDomain(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await addDomainAction(tenant.id, newDomain);
      if (res.ok) {
        setVerifyToken({ domain: newDomain, token: res.verificationToken! });
        setDomains((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            domain: newDomain,
            is_verified: false,
            verification_token: res.verificationToken!,
            created_at: new Date().toISOString(),
          },
        ]);
        setNewDomain("");
        flash("ok", "Domaine ajouté — ajoutez le DNS TXT pour vérifier.");
      } else {
        flash("err", res.error === "domain_exists" ? "Ce domaine existe déjà." : "Domaine invalide.");
      }
    });
  }

  function handleVerify(domainId: string) {
    start(async () => {
      const res = await verifyDomainAction(domainId);
      if (res.ok) {
        setDomains((prev) => prev.map((d) => d.id === domainId ? { ...d, is_verified: true } : d));
        flash("ok", "Domaine marqué comme vérifié.");
      } else {
        flash("err", "Domaine introuvable.");
      }
    });
  }

  function handleRemove(domainId: string) {
    start(async () => {
      const res = await removeDomainAction(domainId);
      if (res.ok) {
        setDomains((prev) => prev.filter((d) => d.id !== domainId));
        flash("ok", "Domaine supprimé.");
      } else {
        flash("err", "Impossible de supprimer ce domaine.");
      }
    });
  }

  return (
    <div className="space-y-8">
      {/* Back + header */}
      <div>
        <Link href="/platform" className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors">
          ← Retour aux boutiques
        </Link>
        <div className="mt-3 flex items-start justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-white">{tenant.name}</h1>
            <p className="mt-1 text-xs font-mono text-neutral-500">/{tenant.slug}</p>
          </div>
          <span
            className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
              tenant.is_active
                ? "bg-emerald-900/50 text-emerald-300"
                : "bg-red-900/50 text-red-300"
            }`}
          >
            <span className={`size-1.5 rounded-full ${tenant.is_active ? "bg-emerald-400" : "bg-red-400"}`} />
            {tenant.is_active ? "Active" : "Suspendue"}
          </span>
        </div>
      </div>

      {/* Flash */}
      {msg && (
        <div
          className={`rounded-lg px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "border border-emerald-700 bg-emerald-900/30 text-emerald-300"
              : "border border-red-700 bg-red-900/30 text-red-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Info card */}
      <Section title="Informations">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <Info label="Propriétaire" value={tenant.ownerEmail} />
          <Info label="Devise" value={tenant.currency} />
          <Info label="Langue" value={tenant.default_locale} />
          <Info label="Créée le" value={new Date(tenant.created_at).toLocaleDateString("fr-TN")} />
        </dl>
      </Section>

      {/* Status control */}
      <Section title="Statut de la boutique">
        <div className="flex items-center gap-4">
          <p className="text-sm text-neutral-400">
            {tenant.is_active
              ? "La boutique est actuellement accessible aux clients."
              : "La boutique est suspendue — les clients voient une page d'erreur."}
          </p>
          <button
            onClick={handleToggleStatus}
            disabled={pending}
            className={`shrink-0 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50 ${
              tenant.is_active
                ? "bg-red-700 hover:bg-red-600 text-white"
                : "bg-emerald-700 hover:bg-emerald-600 text-white"
            }`}
          >
            {tenant.is_active ? "Suspendre" : "Activer"}
          </button>
        </div>
      </Section>

      {/* Feature flags */}
      <Section title="Fonctionnalités">
        <div className="grid gap-2 sm:grid-cols-2">
          {ALL_FEATURES.map(({ key, label }) => {
            const flag = features.find((f) => f.feature === key);
            const enabled = flag?.enabled ?? false;
            return (
              <label
                key={key}
                className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3 cursor-pointer hover:border-neutral-700 transition-colors"
              >
                <span className="text-sm text-neutral-200">{label}</span>
                <button
                  type="button"
                  onClick={() => handleToggleFeature(key, !enabled)}
                  disabled={pending}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    enabled ? "bg-amber-400" : "bg-neutral-700"
                  }`}
                >
                  <span
                    className={`inline-block size-3.5 rounded-full bg-white shadow transition-transform ${
                      enabled ? "translate-x-4.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </label>
            );
          })}
        </div>
      </Section>

      {/* Domains */}
      <Section title="Domaines personnalisés">
        {/* Add domain form */}
        <form onSubmit={handleAddDomain} className="flex gap-2 mb-5">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value.toLowerCase())}
            placeholder="mondomaine.tn"
            className="flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || !newDomain}
            className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-black hover:bg-amber-300 transition-colors disabled:opacity-40"
          >
            Ajouter
          </button>
        </form>

        {/* DNS instruction */}
        {verifyToken && (
          <div className="mb-4 rounded-lg border border-amber-700/60 bg-amber-900/20 p-4 text-xs text-amber-300 space-y-1">
            <p className="font-semibold">Vérification DNS requise pour <code>{verifyToken.domain}</code></p>
            <p>Ajoutez cet enregistrement TXT dans votre gestionnaire DNS :</p>
            <code className="block mt-1 rounded bg-black/40 px-3 py-1.5 font-mono text-[11px] text-amber-200">
              _shop-verify.{verifyToken.domain} → {verifyToken.token}
            </code>
            <p className="text-amber-400/70">Après propagation DNS, cliquez sur &quot;Vérifier&quot; ci-dessous.</p>
          </div>
        )}

        {/* Domain list */}
        {domains.length === 0 ? (
          <p className="text-sm text-neutral-500">Aucun domaine personnalisé.</p>
        ) : (
          <ul className="space-y-2">
            {domains.map((d) => (
              <li
                key={d.id}
                className="flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3"
              >
                <span className={`size-2 rounded-full shrink-0 ${d.is_verified ? "bg-emerald-400" : "bg-amber-400"}`} />
                <span className="flex-1 font-mono text-xs text-neutral-200">{d.domain}</span>
                <span className={`text-[11px] font-semibold ${d.is_verified ? "text-emerald-400" : "text-amber-400"}`}>
                  {d.is_verified ? "Vérifié" : "En attente"}
                </span>
                {!d.is_verified && (
                  <button
                    onClick={() => handleVerify(d.id)}
                    disabled={pending}
                    className="text-[11px] text-amber-400 hover:text-amber-200 font-semibold transition-colors disabled:opacity-40"
                  >
                    Vérifier
                  </button>
                )}
                <button
                  onClick={() => handleRemove(d.id)}
                  disabled={pending}
                  className="text-[11px] text-red-400 hover:text-red-300 transition-colors disabled:opacity-40"
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
      <h2 className="text-xs font-bold uppercase tracking-widest text-neutral-500 border-b border-neutral-800 pb-3">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-neutral-200">{value}</dd>
    </div>
  );
}

