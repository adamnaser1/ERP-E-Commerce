"use client";
import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { loginCustomer, registerCustomer, resetCustomerPassword, quickPhoneLogin } from "../auth-actions";

export default function CustomerLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/";

  const [mode, setMode] = useState<"login" | "register" | "quick" | "reset">("login");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [regForm, setRegForm] = useState({ fullName: "", phone: "", email: "", password: "" });
  const [resetForm, setResetForm] = useState({ email: "", newPassword: "" });
  const [quickForm, setQuickForm] = useState({ fullName: "", phone: "" });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    start(async () => {
      const res = await loginCustomer(loginForm);
      if (res.ok) {
        router.push(next);
        router.refresh();
      } else {
        setError(res.error || "Erreur de connexion.");
      }
    });
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    start(async () => {
      const res = await registerCustomer(regForm);
      if (res.ok) {
        router.push(next);
        router.refresh();
      } else {
        setError(res.error || "Erreur d'inscription.");
      }
    });
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    start(async () => {
      const res = await resetCustomerPassword(resetForm);
      if (res.ok) {
        setSuccessMsg("Mot de passe mis à jour ! Vous êtes maintenant connecté.");
        setTimeout(() => {
          router.push(next);
          router.refresh();
        }, 1000);
      } else {
        setError(res.error || "Échec de réinitialisation.");
      }
    });
  };

  const handleQuickLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    start(async () => {
      const res = await quickPhoneLogin(quickForm);
      if (res.ok) {
        router.push(next);
        router.refresh();
      } else {
        setError(res.error || "Échec de connexion rapide.");
      }
    });
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 animate-fade-in">
      <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl">
        {/* Privilege Member Banner */}
        <div className="mb-6 rounded-2xl bg-neutral-50 border border-neutral-200/80 p-4 text-center">
          <div className="inline-flex size-8 items-center justify-center rounded-xl bg-black text-amber-300 font-serif text-sm shadow-xs mb-2">
            ✦
          </div>
          <h2 className="font-heading text-xs font-bold uppercase tracking-widest text-neutral-900">
            Avantage Client Privilège
          </h2>
          <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
            Bénéficiez automatiquement de <strong>−5% de remise immédiate</strong> sur vos commandes en confirmant avec votre compte !
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 rounded-2xl bg-slate-100 p-1 mb-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setMode("login"); setError(null); }}
            className={`py-2 rounded-xl transition-all ${
              mode === "login" ? "bg-white text-slate-900 shadow-xs font-bold" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => { setMode("register"); setError(null); }}
            className={`py-2 rounded-xl transition-all ${
              mode === "register" ? "bg-white text-slate-900 shadow-xs font-bold" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Inscription
          </button>
          <button
            type="button"
            onClick={() => { setMode("quick"); setError(null); }}
            className={`py-2 rounded-xl transition-all ${
              mode === "quick" ? "bg-white text-slate-900 shadow-xs font-bold" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Téléphone Express
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800 animate-fade-in">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800 animate-fade-in">
            {successMsg}
          </div>
        )}

        {/* MODE 1: Email + Password Login */}
        {mode === "login" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adresse e-mail
              </label>
              <input
                type="email"
                required
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                placeholder="votre@email.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={() => { setMode("reset"); setError(null); setResetForm({ email: loginForm.email, newPassword: "" }); }}
                  className="text-[11px] text-amber-700 hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <input
                type="password"
                required
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-2 w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-98 disabled:opacity-50"
            >
              {pending ? "Connexion en cours…" : "Me connecter et continuer →"}
            </button>
          </form>
        )}

        {/* MODE 2: Register */}
        {mode === "register" && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom complet
              </label>
              <input
                type="text"
                required
                value={regForm.fullName}
                onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                placeholder="Ex : Karim Ben Salem"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Téléphone (8 chiffres)
              </label>
              <input
                type="tel"
                required
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                placeholder="Ex : 25 452 145"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adresse e-mail
              </label>
              <input
                type="email"
                required
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                placeholder="votre@email.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mot de passe (6 caractères min)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={regForm.password}
                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-2 w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-98 disabled:opacity-50"
            >
              {pending ? "Création en cours…" : "Créer mon compte et profiter de −5%"}
            </button>
          </form>
        )}

        {/* MODE 3: Fast Phone Login */}
        {mode === "quick" && (
          <form onSubmit={handleQuickLogin} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed border border-slate-200/60">
              <strong>Connexion express :</strong> Entrez simplement votre nom et numéro de téléphone pour valider vos commandes et débloquer vos <strong>−5% de remise</strong> sans mot de passe à retenir !
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Votre Nom complet
              </label>
              <input
                type="text"
                required
                value={quickForm.fullName}
                onChange={(e) => setQuickForm({ ...quickForm, fullName: e.target.value })}
                placeholder="Ex : Mohamed Ali"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Numéro de Téléphone (8 chiffres)
              </label>
              <input
                type="tel"
                required
                value={quickForm.phone}
                onChange={(e) => setQuickForm({ ...quickForm, phone: e.target.value })}
                placeholder="Ex : 25 452 145"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-2 w-full rounded-xl bg-neutral-900 py-3 text-xs font-bold text-white shadow-md transition hover:bg-neutral-800 active:scale-98 disabled:opacity-50"
            >
              {pending ? "Connexion en cours…" : "Valider mon profil express"}
            </button>
          </form>
        )}

        {/* MODE 4: Password Reset */}
        {mode === "reset" && (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-800 leading-relaxed border border-neutral-200">
              Entrez votre adresse e-mail et choisissez votre nouveau mot de passe pour vous reconnecter immédiatement.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adresse e-mail
              </label>
              <input
                type="email"
                required
                value={resetForm.email}
                onChange={(e) => setResetForm({ ...resetForm, email: e.target.value })}
                placeholder="votre@email.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nouveau mot de passe (6 caractères min)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={resetForm.newPassword}
                onChange={(e) => setResetForm({ ...resetForm, newPassword: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-2 w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-98 disabled:opacity-50"
            >
              {pending ? "Modification en cours…" : "Enregistrer et me connecter →"}
            </button>

            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center text-xs text-slate-500 hover:underline pt-1"
            >
              ← Retour à la connexion classique
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link href="/" className="text-xs text-slate-400 hover:text-slate-600 transition">
            ← Retour à la boutique
          </Link>
        </div>
      </div>
    </div>
  );
}
