"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createPromoAction } from "./actions";

const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";

export function PromoForm() {
  const t = useTranslations("admin.promotions");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [code, setCode] = useState("");
  const [value, setValue] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [limit, setLimit] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createPromoAction({ code, type, value, startsAt, endsAt, usageLimit: limit ? Number(limit) : null });
      if (!res.ok) return setError(t(`errors.${"error" in res ? res.error : "failed"}`));
      setCode(""); setValue(""); setStartsAt(""); setEndsAt(""); setLimit("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3.5 sm:grid-cols-6">
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700 sm:col-span-2">{t("code")}
        <input className={field} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={30} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">{t("type")}
        <select className={field} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="percent">{t("percent")}</option>
          <option value="fixed">{t("fixed")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">{type === "percent" ? "%" : t("amount")}
        <input className={field} dir="ltr" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">{t("limit")}
        <input className={field} dir="ltr" type="number" min={1} value={limit} onChange={(e) => setLimit(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700 sm:col-span-3">{t("starts")}
        <input className={field} type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700 sm:col-span-3">{t("ends")}
        <input className={field} type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-xs font-semibold text-rose-600 sm:col-span-6">{error}</p>}
      <button disabled={pending} className="self-start rounded-xl bg-slate-950 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black disabled:opacity-60 transition sm:col-span-6">
        {t("create")}
      </button>
    </form>
  );
}
