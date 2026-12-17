"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { createManualOrderAction } from "./actions";

export type VariantOption = { id: string; label: string; price: number; stock: number | null };
type Line = { variantId: string; qty: number };
const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";

export function ManualOrderForm({ options, currency }: { options: VariantOption[]; currency: string }) {
  const t = useTranslations("admin.orders.manual");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [customer, setCustomer] = useState({ name: "", phone: "", email: "" });
  const [address, setAddress] = useState({ address: "", city: "", governorate: "", notes: "" });
  const [lines, setLines] = useState<Line[]>([{ variantId: "", qty: 1 }]);
  const [promo, setPromo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const byId = new Map(options.map((o) => [o.id, o]));
  const estimate = lines.reduce((s, l) => s + (byId.get(l.variantId)?.price ?? 0) * l.qty, 0);
  const setLine = (i: number, p: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...p } : l)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const items = lines.filter((l) => l.variantId).map((l) => ({ variantId: l.variantId, qty: l.qty }));
    if (!items.length) return setError(t("errors.validation"));
    start(async () => {
      const res = await createManualOrderAction({
        customer: { ...customer, email: customer.email || "" },
        address: {
          address: address.address,
          city: address.city,
          governorate: address.governorate || undefined,
          notes: address.notes || undefined,
        },
        items,
        promoCode: promo || undefined,
      });
      if (!res.ok) return setError(t(`errors.${"error" in res ? res.error : "failed"}`));
      router.push(`/admin/orders/${res.orderId}`);
    });
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6 pb-10 animate-fade-in">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/admin/orders" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
            ← {t("title")}
          </Link>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1 flex items-center gap-2">
            <span>🛍️</span>
            <span>{t("title")}</span>
          </h1>
        </div>
      </div>

      <section className="grid gap-3.5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs sm:grid-cols-2">
        <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-slate-500 sm:col-span-2">
          👤 {t("customer")}
        </h2>
        <input
          className={field}
          placeholder={t("name")}
          value={customer.name}
          required
          maxLength={120}
          onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
        />
        <input
          className={field}
          placeholder={t("phone")}
          value={customer.phone}
          required
          dir="ltr"
          inputMode="tel"
          onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
        />
        <input
          className={`${field} sm:col-span-2`}
          placeholder={t("email")}
          value={customer.email}
          type="email"
          dir="ltr"
          onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
        />
        <input
          className={`${field} sm:col-span-2`}
          placeholder={t("address")}
          value={address.address}
          required
          minLength={5}
          maxLength={300}
          onChange={(e) => setAddress({ ...address, address: e.target.value })}
        />
        <input
          className={field}
          placeholder={t("city")}
          value={address.city}
          required
          maxLength={100}
          onChange={(e) => setAddress({ ...address, city: e.target.value })}
        />
        <input
          className={field}
          placeholder={t("governorate")}
          value={address.governorate}
          maxLength={100}
          onChange={(e) => setAddress({ ...address, governorate: e.target.value })}
        />
        <input
          className={`${field} sm:col-span-2`}
          placeholder={t("notes")}
          value={address.notes}
          maxLength={500}
          onChange={(e) => setAddress({ ...address, notes: e.target.value })}
        />
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs">
        <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-slate-500">
          📦 {t("items")}
        </h2>
        <div className="space-y-2.5">
          {lines.map((l, i) => (
            <div key={i} className="flex gap-2 items-center">
              <select
                className={field}
                value={l.variantId}
                onChange={(e) => setLine(i, { variantId: e.target.value })}
              >
                <option value="">{t("product")}</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id} disabled={o.stock !== null && o.stock <= 0}>
                    {o.label} — {formatMillimes(o.price, locale, currency)}
                    {o.stock !== null ? ` (${o.stock})` : ""}
                  </option>
                ))}
              </select>
              <input
                className="w-20 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs font-bold text-center focus:bg-white focus:border-slate-900 focus:outline-none"
                type="number"
                min={1}
                max={100}
                value={l.qty}
                dir="ltr"
                onChange={(e) => setLine(i, { qty: Math.max(1, Number(e.target.value) || 1) })}
                aria-label={t("qty")}
              />
              {lines.length > 1 && (
                <button
                  type="button"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-600 hover:bg-rose-100 transition"
                  onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          className="self-start rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          onClick={() => setLines((ls) => [...ls, { variantId: "", qty: 1 }])}
        >
          + {t("addLine")}
        </button>

        <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            className={`${field} max-w-xs`}
            placeholder={t("promo")}
            value={promo}
            dir="ltr"
            maxLength={30}
            onChange={(e) => setPromo(e.target.value.toUpperCase())}
          />
          <div className="text-end">
            <p className="text-xs text-slate-500">{t("estimated")}</p>
            <p className="font-heading text-xl font-extrabold text-slate-950">
              {formatMillimes(estimate, locale, currency)}
            </p>
            <p className="text-[11px] text-slate-400">{t("estimatedHint")}</p>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          ⚠️ {error}
        </div>
      )}

      <button
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-black disabled:opacity-60 transition active:scale-95"
      >
        {pending && <span className="size-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
        <span>{pending ? t("creating") : t("create")}</span>
      </button>
    </form>
  );
}
