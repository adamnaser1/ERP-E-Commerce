import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { AccountForm } from "./AccountForm";

export default async function AccountPage() {
  const { role } = await requireAdmin();
  const t = await getTranslations("admin.account");
  return (
    <div className="space-y-6 pb-10 animate-fade-in max-w-2xl">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <span>👤</span>
            <span>{t("title")}</span>
          </h1>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-700">
          {role}
        </span>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <AccountForm />
      </div>
    </div>
  );
}
