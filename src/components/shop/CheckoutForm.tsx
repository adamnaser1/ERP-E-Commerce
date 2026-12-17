"use client";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";
import { GOVERNORATES } from "@/lib/shop/governorates";
import { useQuote } from "@/lib/shop/useQuote";
import { placeOrderAction } from "@/app/[locale]/(shop)/actions";
import { Totals } from "./Totals";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const field =
  "w-full rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 shadow-2xs transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function CheckoutForm({
  initialCustomer = null,
  enabledProviders = [],
  loyaltySettings = { enabled: true, millimesPerPoint: 50, minRedeemPoints: 20 },
}: {
  initialCustomer?: { id: string; fullName: string; phone: string; email: string; loyaltyPoints?: number } | null;
  enabledProviders?: string[];
  loyaltySettings?: { enabled: boolean; millimesPerPoint: number; minRedeemPoints: number };
}) {
  const t = useTranslations("shop.checkout");
  const tc = useTranslations("shop.cart");
  const locale = useLocale();
  const router = useRouter();
  const { items, ready, promo, clear } = useCart();
  const [f, setF] = useState({
    name: initialCustomer?.fullName ?? "",
    phone: initialCustomer?.phone ?? "",
    email: initialCustomer?.email ?? "",
    address: "",
    city: "",
    governorate: "",
    notes: "",
  });
  const [useLoyalty, setUseLoyalty] = useState(false);
  const availablePoints = initialCustomer?.loyaltyPoints ?? 0;
  const canUseLoyalty =
    loyaltySettings.enabled && availablePoints >= loyaltySettings.minRedeemPoints;
  const { quote, refresh } = useQuote(
    f.governorate,
    useLoyalty && canUseLoyalty ? availablePoints : 0
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "konnect" | "flouci" | "paymee">("cod");

  const isConnected = !!initialCustomer;
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  const set =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    if (ready && items.length === 0 && !pending) router.replace("/cart");
  }, [ready, items.length, pending, router]);

  // Capture abandoned checkout cart when customer enters phone/email
  useEffect(() => {
    if (!quote || quote.lines.length === 0) return;
    const cleanPhone = f.phone.replace(/[\s.-]/g, "");
    const hasContact = cleanPhone.length >= 8 || f.email.includes("@");
    if (!hasContact) return;

    const timer = setTimeout(() => {
      let sessionKey = "";
      try {
        sessionKey = sessionStorage.getItem("checkout_session_key") || "";
        if (!sessionKey) {
          sessionKey = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
          sessionStorage.setItem("checkout_session_key", sessionKey);
        }
      } catch {
        sessionKey = `chk_${cleanPhone || f.email}`;
      }

      fetch("/api/shop/abandoned-cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionKey,
          customerName: f.name.trim() || undefined,
          customerPhone: cleanPhone || undefined,
          customerEmail: f.email.trim() || undefined,
          items: quote.lines.map((l) => ({
            name: l.name ?? "Article",
            qty: l.qty,
            lineTotal: l.line_total ?? 0,
          })),
          subtotalMillimes: quote.subtotal,
        }),
      }).catch(() => {});
    }, 1500);

    return () => clearTimeout(timer);
  }, [f.name, f.phone, f.email, quote]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await placeOrderAction({
        customer: { name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim() || undefined },
        address: {
          address: f.address.trim(),
          city: f.city.trim(),
          governorate: f.governorate || undefined,
          notes: f.notes.trim() || undefined,
        },
        items,
        promoCode: promo || undefined,
        loyaltyPoints: useLoyalty && canUseLoyalty ? availablePoints : 0,
        paymentMethod: paymentMethod,
        turnstileToken: turnstileToken ?? undefined,
      });

      if (!res.ok) {
        const err = "error" in res ? res.error : "failed";
        if (err === "out_of_stock" || err === "unavailable" || err === "invalid_promo") refresh();
        return setError(t(`errors.${err}`));
      }

      clear();
      if ("payUrl" in res && res.payUrl) {
        window.location.href = res.payUrl;
      } else {
        router.push(`/order/${res.orderId}`);
      }
    });
  }

  if (!ready || !quote) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem] animate-pulse">
        <div className="h-96 rounded-3xl bg-slate-100" />
        <div className="h-80 rounded-3xl bg-slate-100" />
      </div>
    );
  }

  const money = (m: number) => formatMillimes(m, locale, quote.currency);

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_24rem] animate-fade-in">
      <div className="flex flex-col gap-6">
        {/* Customer Membership Banner */}
        {isConnected ? (
          <div className="flex items-center justify-between rounded-2xl border border-neutral-200 bg-neutral-50/80 p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-xl bg-black text-amber-300 text-sm font-serif shadow-xs">
                ✦
              </span>
              <div>
                <p className="font-heading text-xs font-bold text-neutral-900 tracking-wide uppercase">
                  Compte Membre · {initialCustomer?.fullName}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Remise membre de −5% automatiquement déduite sur cette commande.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-neutral-900 text-white px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase">
              Actif
            </span>
          </div>
        ) : (
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4 shadow-2xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-black text-amber-300 text-xs font-serif shadow-xs">
                ✦
              </span>
              <div>
                <p className="text-xs font-semibold text-neutral-800">
                  Client membre ? Bénéficiez de <strong>−5% de remise immédiate</strong>.
                </p>
                <p className="text-[11px] text-neutral-500">
                  Connectez-vous ou commandez directement ci-dessous en tant qu'invité.
                </p>
              </div>
            </div>
            <Link
              href="/login?next=/checkout"
              className="text-xs font-bold uppercase tracking-wider text-black underline underline-offset-4 hover:opacity-70 shrink-0"
            >
              Se connecter →
            </Link>
          </div>
        )}

        {/* Contact Info Card */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="7" r="4" />
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              </svg>
            </span>
            <h2 className="font-heading text-base font-bold text-slate-900">{t("contact")}</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("name")} *
              </label>
              <input
                className={field}
                placeholder="Ex: Mohamed Ben Ali"
                value={f.name}
                onChange={set("name")}
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("phone")} *
                </label>
                <input
                  className={field}
                  placeholder="Ex: 22 123 456"
                  value={f.phone}
                  onChange={set("phone")}
                  required
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  pattern="^(\+216|00216)?[\s.\-]?([0-9][\s.\-]?){8}$"
                  title={t("phoneHint")}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("email")}
                </label>
                <input
                  className={field}
                  type="email"
                  placeholder="contact@example.com"
                  value={f.email}
                  onChange={set("email")}
                  dir="ltr"
                  autoComplete="email"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Delivery Address Card */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1-18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </span>
            <h2 className="font-heading text-base font-bold text-slate-900">{t("delivery")}</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("address")} *
              </label>
              <input
                className={field}
                placeholder="Ex: Rue Habib Bourguiba, Résidence Les Fleurs"
                value={f.address}
                onChange={set("address")}
                required
                minLength={5}
                maxLength={300}
                autoComplete="street-address"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("city")} *
                </label>
                <input
                  className={field}
                  placeholder="Ex: Sfax Ville"
                  value={f.city}
                  onChange={set("city")}
                  required
                  maxLength={100}
                  autoComplete="address-level2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("governorate")} *
                </label>
                <select
                  className={field}
                  value={f.governorate}
                  onChange={set("governorate")}
                  required
                >
                  <option value="">Sélectionner un gouvernorat</option>
                  {GOVERNORATES.map((g) => (
                    <option key={g.fr} value={g.fr}>
                      {locale === "ar" ? g.ar : g.fr}
                    </option>
                  ))}
                </select>
                {f.governorate && quote && (
                  <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-emerald-50/60 border border-emerald-200/70 px-2.5 py-1 text-[11px] text-emerald-900">
                    <span>🚚</span>
                    <span>
                      {quote.zone_name ? `${quote.zone_name} : ` : ""}
                      {quote.shipping === 0 ? (
                        <strong className="text-emerald-700 font-bold">Livraison offerte 🎉</strong>
                      ) : (
                        <strong>{money(quote.shipping)}</strong>
                      )}
                      {quote.estimated_delivery ? ` • Livraison estimée : ${quote.estimated_delivery}` : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("notes")}
              </label>
              <textarea
                className={field}
                rows={2}
                placeholder="Instructions particulières de livraison..."
                value={f.notes}
                onChange={set("notes")}
                maxLength={500}
              />
            </div>
          </div>
        </section>

        {/* Payment Method Card */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs space-y-3">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 text-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </span>
            <h2 className="font-heading text-base font-bold text-slate-900">{t("payment")}</h2>
          </div>

          <div className="space-y-3">
            {/* Cash on Delivery */}
            <label
              className={`flex items-start gap-4 rounded-2xl border-2 p-4 cursor-pointer transition shadow-2xs ${
                paymentMethod === "cod"
                  ? "border-slate-900 bg-slate-50/70"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
              onClick={() => setPaymentMethod("cod")}
            >
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === "cod"}
                onChange={() => setPaymentMethod("cod")}
                className="mt-1 h-4 w-4 text-slate-900 focus:ring-slate-900 cursor-pointer"
              />
              <div className="flex-1">
                <span className="block font-heading text-sm font-bold text-slate-900">
                  {t("cod")}
                </span>
                <span className="text-xs text-slate-500 mt-0.5 block leading-relaxed">
                  {t("codHint")}
                </span>
              </div>
              <div className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="2" y="6" width="20" height="12" rx="2" />
                  <circle cx="12" cy="12" r="2" />
                  <path d="M6 12h.01M18 12h.01" />
                </svg>
              </div>
            </label>

            {/* Konnect */}
            {enabledProviders.includes("konnect") && (
              <label
                className={`flex items-start gap-4 rounded-2xl border-2 p-4 cursor-pointer transition shadow-2xs ${
                  paymentMethod === "konnect"
                    ? "border-slate-900 bg-slate-50/70"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
                onClick={() => setPaymentMethod("konnect")}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "konnect"}
                  onChange={() => setPaymentMethod("konnect")}
                  className="mt-1 h-4 w-4 text-slate-900 focus:ring-slate-900 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="block font-heading text-sm font-bold text-slate-900">
                      Konnect · Carte Bancaire & e-DINAR
                    </span>
                    <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[9px] font-bold tracking-wider uppercase">
                      Sécurisé
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 mt-0.5 block leading-relaxed">
                    Cartes bancaires (CIB, Visa, Mastercard) et e-DINAR de la Poste Tunisienne.
                  </span>
                </div>
                <div className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <line x1="2" y1="10" x2="22" y2="10" />
                  </svg>
                </div>
              </label>
            )}

            {/* Flouci */}
            {enabledProviders.includes("flouci") && (
              <label
                className={`flex items-start gap-4 rounded-2xl border-2 p-4 cursor-pointer transition shadow-2xs ${
                  paymentMethod === "flouci"
                    ? "border-slate-900 bg-slate-50/70"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
                onClick={() => setPaymentMethod("flouci")}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "flouci"}
                  onChange={() => setPaymentMethod("flouci")}
                  className="mt-1 h-4 w-4 text-slate-900 focus:ring-slate-900 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="block font-heading text-sm font-bold text-slate-900">
                      Flouci · Application Mobile & Carte
                    </span>
                    <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[9px] font-bold tracking-wider uppercase">
                      Instantané
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 mt-0.5 block leading-relaxed">
                    Règlement mobile par QR code bancaire ou portefeuille Flouci.
                  </span>
                </div>
                <div className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="5" y="2" width="14" height="20" rx="2" />
                    <line x1="12" y1="18" x2="12.01" y2="18" />
                  </svg>
                </div>
              </label>
            )}

            {/* Paymee */}
            {enabledProviders.includes("paymee") && (
              <label
                className={`flex items-start gap-4 rounded-2xl border-2 p-4 cursor-pointer transition shadow-2xs ${
                  paymentMethod === "paymee"
                    ? "border-slate-900 bg-slate-50/70"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
                onClick={() => setPaymentMethod("paymee")}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "paymee"}
                  onChange={() => setPaymentMethod("paymee")}
                  className="mt-1 h-4 w-4 text-slate-900 focus:ring-slate-900 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="block font-heading text-sm font-bold text-slate-900">
                      Paymee · Carte Bancaire
                    </span>
                    <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[9px] font-bold tracking-wider uppercase">
                      Sécurisé
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 mt-0.5 block leading-relaxed">
                    Cartes bancaires nationales et internationales via la passerelle Paymee.
                  </span>
                </div>
                <div className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <line x1="2" y1="10" x2="22" y2="10" />
                  </svg>
                </div>
              </label>
            )}
          </div>
        </section>
      </div>

      {/* Order Summary Aside */}
      <aside className="flex h-fit flex-col gap-5 rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs lg:sticky lg:top-24">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="font-heading text-base font-bold text-slate-900">{t("summary")}</h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
            {quote.lines.length} article(s)
          </span>
        </div>

        {/* Line Items List */}
        <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto pr-1">
          {quote.lines.map((l) => (
            <li key={l.variant_id} className="flex justify-between items-center py-2.5 text-xs gap-3">
              <div className="min-w-0 flex-1 truncate">
                <span className="font-semibold text-slate-800 block truncate">{l.name ?? "—"}</span>
                <span className="text-[11px] text-slate-400">Quantité : {l.qty}</span>
              </div>
              {l.line_total !== null && (
                <span className="font-bold text-slate-900 shrink-0">{money(l.line_total)}</span>
              )}
            </li>
          ))}
        </ul>

        {/* Loyalty Points Redemption Card */}
        {initialCustomer && loyaltySettings.enabled && (
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs">
                <p className="font-bold text-slate-900">🎁 Vos points de fidélité</p>
                <p className="text-[11px] text-slate-600">
                  Solde : <strong>{availablePoints} pts</strong> (≈{" "}
                  {money(availablePoints * loyaltySettings.millimesPerPoint)})
                </p>
              </div>
              {canUseLoyalty ? (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-900">
                  <input
                    type="checkbox"
                    checked={useLoyalty}
                    onChange={(e) => setUseLoyalty(e.target.checked)}
                    className="size-4 accent-black rounded"
                  />
                  <span>Utiliser</span>
                </label>
              ) : (
                <span className="text-[10px] font-medium text-slate-500">
                  Min {loyaltySettings.minRedeemPoints} pts
                </span>
              )}
            </div>
          </div>
        )}

        {/* Totals Recalculation */}
        <div className="border-t border-slate-100 pt-3">
          <Totals quote={quote} />
        </div>

        {/* Warnings & Errors */}
        {!quote.can_order && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {tc("fixCart")}{" "}
            <Link href="/cart" className="underline font-bold">
              {tc("title")}
            </Link>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 shadow-2xs animate-fade-in flex items-start gap-2.5">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 mt-0.5 text-rose-600">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {/* Turnstile CAPTCHA — renders Cloudflare widget when site key is configured */}
        <div className="flex justify-center">
          <TurnstileWidget onToken={setTurnstileToken} />
        </div>

        {/* Primary Submit Button (Always available for both members and guests) */}
        <button
          type="submit"
          disabled={pending || !quote.can_order}
          className="group relative flex w-full items-center justify-center gap-2 rounded-2xl bg-black py-4 text-xs font-bold uppercase tracking-widest text-white shadow-md transition-all hover:bg-neutral-800 hover:shadow-lg disabled:opacity-50 active:scale-98 cursor-pointer"
        >
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              <span>{paymentMethod !== "cod" ? "Redirection vers le paiement…" : t("placing")}</span>
            </span>
          ) : (
            <span>
              {paymentMethod !== "cod"
                ? `Payer en ligne · ${money(quote.total)}`
                : t("place", { total: money(quote.total) })}
            </span>
          )}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-center text-[11px] text-neutral-400 font-medium">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>{t("secureNote")}</span>
        </div>
      </aside>
    </form>
  );
}
