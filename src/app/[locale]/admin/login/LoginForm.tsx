"use client";
import { useState, useActionState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { loginAction } from "../actions";
import { TurnstileWidget } from "@/components/TurnstileWidget";

type LoginRole = "admin" | "staff" | "cashier" | "accountant";

const ROLE_META: Record<
  LoginRole,
  {
    icon: string;
    badgeBg: string;
    label: Record<"fr" | "ar" | "en", string>;
    title: Record<"fr" | "ar" | "en", string>;
    desc: Record<"fr" | "ar" | "en", string>;
  }
> = {
  admin: {
    icon: "👑",
    badgeBg: "bg-slate-950 text-white",
    label: { fr: "Admin", ar: "إدارة", en: "Admin" },
    title: {
      fr: "Espace Administrateur",
      ar: "بوابة الإدارة والمالك",
      en: "Administrator Portal",
    },
    desc: {
      fr: "Accès complet : tableau de bord, équipe, finances, automatisations et paramètres.",
      ar: "صلاحيات كاملة: لوحة القيادة، الفريق، المالية، الأتمتة والإعدادات.",
      en: "Full access: dashboard, team, treasury, automations, and store settings.",
    },
  },
  staff: {
    icon: "👔",
    badgeBg: "bg-indigo-600 text-white",
    label: { fr: "Staff", ar: "موظف", en: "Staff" },
    title: {
      fr: "Espace Employé (Staff)",
      ar: "بوابة الموظف",
      en: "Staff Workspace",
    },
    desc: {
      fr: "Gestion des commandes, catalogue produits, inventaire et statistiques.",
      ar: "إدارة الطلبات، المنتجات، المخزون ومتابعة الإحصائيات.",
      en: "Manage orders, products, inventory, and store analytics.",
    },
  },
  cashier: {
    icon: "🖥️",
    badgeBg: "bg-emerald-600 text-white",
    label: { fr: "Caissier", ar: "كاشير", en: "Cashier" },
    title: {
      fr: "Espace Caissier (POS)",
      ar: "بوابة الكاشير (نقطة البيع)",
      en: "Cashier POS Portal",
    },
    desc: {
      fr: "Accès direct à la Caisse Enregistreuse, Sessions Z et Carnet Crédit (Ájel).",
      ar: "دخول مباشر إلى الكاسة، إغلاق الجلسات Z ودفتر الديون (الآجل).",
      en: "Direct access to POS Register, Z-Sessions, and Ájel Credit ledger.",
    },
  },
  accountant: {
    icon: "⚖️",
    badgeBg: "bg-amber-600 text-white",
    label: { fr: "Comptable", ar: "محاسب", en: "Accountant" },
    title: {
      fr: "Espace Comptabilité",
      ar: "بوابة المحاسبة",
      en: "Accountant Portal",
    },
    desc: {
      fr: "Trésorerie, dépenses, règlements livreurs COD et exports fiscaux TVA.",
      ar: "الخزينة، المصاريف، تسوية شركات التوصيل وتقارير الضريبة.",
      en: "Treasury, expenses, courier COD settlements, and VAT tax reports.",
    },
  },
};

export function LoginForm({
  shopName = "Boutique",
  turnstileSiteKey,
}: {
  shopName?: string;
  turnstileSiteKey?: string;
}) {
  const t = useTranslations("admin.login");
  const localeRaw = useLocale();
  const lang: "fr" | "ar" | "en" =
    localeRaw === "ar" ? "ar" : localeRaw === "en" ? "en" : "fr";

  const [selectedRole, setSelectedRole] = useState<LoginRole>("admin");
  const [showPw, setShowPw] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [state, formAction, pending] = useActionState(loginAction, null);

  useEffect(() => {
    if (state?.error) {
      setTurnstileResetKey((k) => k + 1);
    }
  }, [state]);

  async function handleSubmit(formData: FormData) {
    formData.set("cf-turnstile-response", turnstileToken ?? "");
    return formAction(formData);
  }

  const errorKey = state?.error;
  const errorMessage =
    errorKey === "rate_limited"
      ? lang === "ar"
        ? "محاولات كثيرة جداً. حاول مجدداً بعد 10 دقائق."
        : lang === "en"
          ? "Too many attempts. Try again in 10 minutes."
          : "Trop de tentatives. Réessayez dans 10 minutes."
      : errorKey === "captcha_failed"
        ? lang === "ar"
          ? "فشل التحقق الأمني. أعد تحميل الصفحة."
          : lang === "en"
            ? "Security check failed. Reload the page."
            : "Vérification de sécurité échouée. Rechargez la page."
        : errorKey
          ? t("error")
          : null;

  const activeMeta = ROLE_META[selectedRole];

  return (
    <form action={handleSubmit} className="flex flex-col gap-5" dir={lang === "ar" ? "rtl" : "ltr"}>
      {/* Role Selector Pills */}
      <div className="space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          {lang === "ar" ? "اختر بوابة الدخول" : lang === "en" ? "Select Workspace" : "Profil d'accès"}
        </span>
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
          {(Object.keys(ROLE_META) as LoginRole[]).map((r) => {
            const m = ROLE_META[r];
            const active = selectedRole === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-white text-slate-950 shadow-sm scale-[1.02]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span className="text-sm">{m.icon}</span>
                <span>{m.label[lang]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Role Header */}
      <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 flex items-start gap-3">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-base shadow-xs ${activeMeta.badgeBg}`}
        >
          {activeMeta.icon}
        </div>
        <div className="space-y-0.5">
          <h1 className="font-heading text-base font-extrabold text-slate-950 leading-tight">
            {activeMeta.title[lang]}
          </h1>
          <p className="text-[11px] leading-relaxed text-slate-500">{activeMeta.desc[lang]}</p>
        </div>
      </div>

      {/* Email Field */}
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
        <span>{t("email")}</span>
        <input
          name="email"
          type="email"
          required
          dir="ltr"
          autoComplete="username"
          placeholder={`staff@${shopName.toLowerCase().replace(/\s+/g, "")}.tn`}
          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-950 focus:outline-none transition"
        />
      </label>

      {/* Password Field with Toggle */}
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
        <span>{t("password")}</span>
        <div className="relative">
          <input
            name="password"
            type={showPw ? "text" : "password"}
            required
            dir="ltr"
            minLength={8}
            autoComplete="current-password"
            placeholder="••••••••••••"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 pe-10 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-950 focus:outline-none transition"
          />
          <button
            type="button"
            onClick={() => setShowPw((s) => !s)}
            aria-label="Afficher / masquer"
            className="absolute end-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 p-1"
          >
            {showPw ? "🙈" : "👁️"}
          </button>
        </div>
      </label>

      {/* Turnstile CAPTCHA widget */}
      <TurnstileWidget
        onToken={setTurnstileToken}
        siteKey={turnstileSiteKey}
        resetKey={turnstileResetKey}
      />

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
        >
          ⚠️ {errorMessage}
        </div>
      )}

      <button
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-md hover:bg-black disabled:opacity-60 active:scale-[0.99] transition cursor-pointer"
      >
        {pending && (
          <span className="size-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
        )}
        <span>{pending ? (lang === "ar" ? "جاري الدخول…" : "Connexion…") : t("submit")}</span>
      </button>

      <p className="text-center text-[10px] text-slate-400">
        🔒 {lang === "ar"
          ? "حماية ثنائية (MFA) وصلاحيات مخصصة حسب الدور"
          : lang === "en"
            ? "2FA protected · Role-based access enforced server-side"
            : "Connexion sécurisée 2FA · Droits vérifiés côté serveur"}
      </p>
    </form>
  );
}
