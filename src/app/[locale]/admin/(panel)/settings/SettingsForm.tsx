"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { TVA_RATES } from "@/lib/validation/product";
import { saveSettingsAction } from "./actions";

const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";

export type SettingsValues = {
  name: string; memberDiscount: number; shippingFee: string; freeOver: string; shippingTva: number;
  legalName: string; taxId: string; tradeRegister: string; address: string; phone: string; email: string;
  timbre: string; invoiceFooter: string;
};

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("admin.common");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const res = await saveSettingsAction(v);
      setMsg(res.ok ? { ok: true, text: t("saved") } : { ok: false, text: t(`errors.${"error" in res ? res.error : "failed"}`) });
      if (res.ok) router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">{t("shopName")}
        <input className={field} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required maxLength={80} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Remise client connecté (%)</span>
        <input
          className={field}
          type="number"
          min={0}
          max={100}
          value={v.memberDiscount}
          onChange={(e) => setV({ ...v, memberDiscount: Number(e.target.value) || 0 })}
        />
        <span className="text-xs text-foreground/60">
          Remise accordée automatiquement aux clients connectés lors de leur commande (ex : 5 pour −5%). Mettre 0 pour désactiver.
        </span>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("shippingFee")}
        <input className={field} dir="ltr" inputMode="decimal" value={v.shippingFee} onChange={(e) => setV({ ...v, shippingFee: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("freeOver")}
        <input className={field} dir="ltr" inputMode="decimal" value={v.freeOver} onChange={(e) => setV({ ...v, freeOver: e.target.value })} />
        <span className="text-xs text-foreground/60">{t("freeOverHint")}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("shippingTva")}
        <select className={field} value={v.shippingTva} onChange={(e) => setV({ ...v, shippingTva: Number(e.target.value) })}>
          {TVA_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
        </select>
      </label>
      <h2 className="mt-4 border-t pt-4 font-medium">{t("fiscalTitle")}</h2>
      {([["legalName", "legalName"], ["taxId", "taxId"], ["tradeRegister", "tradeRegister"], ["address", "address"], ["phone", "phone"], ["email", "email"]] as const).map(([k, label]) => (
        <label key={k} className="flex flex-col gap-1 text-sm">{t(label)}
          <input className={field} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} dir={k === "taxId" || k === "phone" || k === "email" ? "ltr" : undefined} />
        </label>
      ))}
      <label className="flex flex-col gap-1 text-sm">{t("timbre")}
        <input className={field} dir="ltr" inputMode="decimal" value={v.timbre} onChange={(e) => setV({ ...v, timbre: e.target.value })} />
        <span className="text-xs text-foreground/60">{t("timbreHint")}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("invoiceFooter")}
        <textarea className={field} rows={3} value={v.invoiceFooter} onChange={(e) => setV({ ...v, invoiceFooter: e.target.value })} maxLength={500} />
      </label>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
      <button disabled={pending} className="self-start rounded-theme bg-primary px-6 py-2 text-on-primary disabled:opacity-60">
        {pending ? tc("saving") : tc("save")}
      </button>
    </form>
  );
}
