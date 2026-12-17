"use client";
import { useState } from "react";
import { useLocale } from "next-intl";

export function BackInStockForm({
  productId,
  variantId,
}: {
  productId: string;
  variantId?: string | null;
}) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";

  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contact.trim() || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/shop/stock-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          variantId: variantId || null,
          channel,
          contact: contact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.error === "invalid_email") {
          setError(isAr ? "يرجى إدخال بريد إلكتروني صحيح." : isEn ? "Please enter a valid email." : "Veuillez saisir une adresse e-mail valide.");
        } else if (data.error === "invalid_phone") {
          setError(isAr ? "يرجى إدخال رقم واتساب صحيح (8 أرقام)." : isEn ? "Please enter a valid 8-digit phone." : "Veuillez saisir un numéro WhatsApp valide (8 chiffres).");
        } else {
          setError(isAr ? "تعذر تسجيل التنبيه." : isEn ? "Could not subscribe." : "Impossible d'enregistrer l'alerte.");
        }
      } else {
        setDone(true);
        setContact("");
      }
    } catch {
      setError(isAr ? "خطأ في الاتصال." : isEn ? "Network error." : "Erreur réseau.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
        <span>✓</span>
        <span>
          {isAr
            ? "تم تسجيل طلبك! سنعلمك فور توفر المنتج."
            : isEn
            ? "You're on the list! We'll notify you as soon as it's back in stock."
            : "C'est noté ! Vous serez prévenu dès le retour en stock."}
        </span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-amber-200/80 bg-amber-50/50 dark:border-amber-900/40 dark:bg-amber-950/20 p-3.5 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-800 dark:text-foreground">
          🔔 {isAr ? "أعلمني عند التوفر" : isEn ? "Notify me when available" : "Prévenez-moi dès le retour en stock"}
        </p>
        <div className="flex rounded-lg border border-slate-200 dark:border-foreground/15 bg-white dark:bg-surface p-0.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => { setChannel("email"); setError(null); }}
            className={`rounded-md px-2 py-0.5 transition ${channel === "email" ? "bg-black text-white dark:bg-primary dark:text-on-primary" : "text-slate-500"}`}
          >
            E-mail
          </button>
          <button
            type="button"
            onClick={() => { setChannel("whatsapp"); setError(null); }}
            className={`rounded-md px-2 py-0.5 transition ${channel === "whatsapp" ? "bg-emerald-600 text-white" : "text-slate-500"}`}
          >
            WhatsApp
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type={channel === "email" ? "email" : "tel"}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder={
            channel === "email"
              ? isEn ? "your@email.com" : "votre@email.com"
              : "25 000 000"
          }
          dir="ltr"
          required
          className="w-full rounded-lg border border-slate-200 dark:border-foreground/15 bg-white dark:bg-surface px-3 py-2 text-xs text-slate-900 dark:text-foreground focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitting}
          className="shrink-0 rounded-lg bg-black dark:bg-primary px-3.5 py-2 text-xs font-bold text-white dark:text-on-primary hover:opacity-90 transition disabled:opacity-60"
        >
          {submitting ? "…" : isAr ? "إرسال" : isEn ? "Notify me" : "M'alerter"}
        </button>
      </div>

      {error && (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </form>
  );
}
