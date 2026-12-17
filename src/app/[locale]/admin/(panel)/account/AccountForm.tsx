"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export function AccountForm() {
  const t = useTranslations("admin.account");
  const [supabase] = useState(() => createClient());
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 12) return setMsg({ ok: false, text: t("tooShort") });
    if (pw !== pw2) return setMsg({ ok: false, text: t("mismatch") });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw }); // requires the 2FA-verified session
    setBusy(false);
    if (error) return setMsg({ ok: false, text: t("error") });
    setPw(""); setPw2("");
    setMsg({ ok: true, text: t("updated") });
  }

  const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";
  return (
    <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">{t("newPassword")}
        <input className={field} type="password" autoComplete="new-password" minLength={12} required value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">{t("confirm")}
        <input className={field} type="password" autoComplete="new-password" minLength={12} required value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </label>
      {msg && <p role="status" className={`text-xs font-semibold ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
      <button disabled={busy} className="self-start rounded-xl bg-slate-950 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black disabled:opacity-60 transition">{t("update")}</button>
    </form>
  );
}
