"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { addMemberAction } from "./actions";

const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";

function randomPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(16));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function AddMemberForm() {
  const t = useTranslations("admin.team");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "staff" | "cashier" | "accountant">("staff");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const res = await addMemberAction({ email, role, password });
      if (!res.ok) return setMsg({ ok: false, text: t(`errors.${"error" in res ? res.error : "failed"}`) });
      setMsg({ ok: true, text: res.existing ? t("existing") : t("created", { password }) });
      setEmail(""); setPassword("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3.5 sm:grid-cols-6">
      <p className="text-xs text-slate-500 sm:col-span-6">{t("addHint")}</p>
      <input className={`${field} sm:col-span-4`} type="email" required dir="ltr" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} />
      <select className={`${field} sm:col-span-2`} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
        <option value="staff">{t("roles.staff")}</option>
        <option value="cashier">{t("roles.cashier")}</option>
        <option value="accountant">{t("roles.accountant")}</option>
        <option value="admin">{t("roles.admin")}</option>
      </select>
      <div className="flex gap-2 sm:col-span-6">
        <input className={field} required minLength={12} dir="ltr" placeholder={t("password")} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="button" className="whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 transition" onClick={() => setPassword(randomPassword())}>{t("generate")}</button>
      </div>
      {msg && <p role="status" className={`text-xs font-semibold sm:col-span-6 ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
      <button disabled={pending} className="self-start rounded-xl bg-slate-950 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black disabled:opacity-60 transition sm:col-span-6">{t("create")}</button>
    </form>
  );
}
