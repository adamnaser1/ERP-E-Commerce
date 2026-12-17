import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { AddMemberForm } from "./AddMemberForm";
import { changeRoleAction, removeMemberAction } from "./actions";

type Role = "owner" | "admin" | "staff" | "cashier" | "accountant";

const ROLE_CONFIG: Record<Role, { label: string; bg: string; text: string; dot: string }> = {
  owner: { label: "Owner", bg: "bg-violet-100", text: "text-violet-700", dot: "bg-violet-500" },
  admin: { label: "Admin", bg: "bg-blue-100", text: "text-blue-700", dot: "bg-blue-500" },
  staff: { label: "Staff", bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-500" },
  cashier: { label: "Caissier", bg: "bg-emerald-100", text: "text-emerald-700", dot: "bg-emerald-500" },
  accountant: { label: "Comptable", bg: "bg-amber-100", text: "text-amber-700", dot: "bg-amber-500" },
};

const ERRORS = ["cannot_self", "cannot_owner", "failed"];

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, tenant, userId } = await requireAdmin(["owner"]);
  const t = await getTranslations("admin.team");
  const tc = await getTranslations("admin.common");

  const { data } = await supabase.rpc("list_team", { p_tenant: tenant.id });
  const members = (data ?? []) as { user_id: string; email: string; role: Role }[];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h1 className="font-heading text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("addHint")}</p>
      </div>

      {/* Error Banner */}
      {error && ERRORS.includes(error) && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <span className="text-red-500">⚠️</span>
          <p role="alert" className="text-sm font-medium text-red-700">{t(`errors.${error}`)}</p>
        </div>
      )}

      {/* Add Member Form */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-slate-400">
          {t("create")} / {t("addHint")}
        </h2>
        <AddMemberForm />
      </div>

      {/* Members List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-bold text-slate-900">
            Membres de l&apos;équipe
            <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">
              {members.length}
            </span>
          </h2>
        </div>

        <ul className="divide-y divide-slate-100">
          {members.map((m) => {
            const roleCfg = ROLE_CONFIG[m.role] ?? ROLE_CONFIG.staff;
            const isSelf = m.user_id === userId;
            const isOwner = m.role === "owner";

            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-6 py-4 transition hover:bg-slate-50/60">
                {/* Avatar */}
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/70 text-sm font-bold text-white shadow-sm">
                  {m.email.slice(0, 1).toUpperCase()}
                </div>

                {/* Email */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900" dir="ltr">{m.email}</p>
                  {isSelf && <p className="text-xs text-primary font-medium">C&apos;est vous</p>}
                </div>

                {/* Role Badge */}
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${roleCfg.bg} ${roleCfg.text}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${roleCfg.dot}`} />
                  {t(`roles.${m.role}`)}
                </span>

                {/* Actions */}
                {!isOwner && !isSelf && (
                  <div className="flex items-center gap-2">
                    <form action={changeRoleAction} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={m.user_id} />
                      <select
                        name="role"
                        defaultValue={m.role}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 shadow-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
                      >
                        <option value="staff">{t("roles.staff")}</option>
                        <option value="cashier">{t("roles.cashier")}</option>
                        <option value="accountant">{t("roles.accountant")}</option>
                        <option value="admin">{t("roles.admin")}</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-slate-700 active:scale-95"
                      >
                        {t("changeRole")}
                      </button>
                    </form>

                    <form action={removeMemberAction}>
                      <input type="hidden" name="userId" value={m.user_id} />
                      <button
                        type="submit"
                        className="rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 active:scale-95"
                      >
                        {tc("delete")}
                      </button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}

          {members.length === 0 && (
            <li className="px-6 py-10 text-center text-sm text-slate-400">
              Aucun membre dans l&apos;équipe pour l&apos;instant.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
