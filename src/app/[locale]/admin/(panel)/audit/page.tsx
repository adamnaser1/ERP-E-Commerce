import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";

const PAGE = 50;
type Row = {
  id: number;
  actor_id: string | null;
  actor_type: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  diff: unknown;
  created_at: string;
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const t = await getTranslations("admin.audit");
  const tc = await getTranslations("admin.common");
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));

  const { data, count } = await supabase
    .from("audit_log")
    .select("id, actor_id, actor_type, action, entity, entity_id, diff, created_at", {
      count: "exact",
    })
    .eq("tenant_id", tenant.id)
    .order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  const rows = (data ?? []) as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  const { data: team } = await supabase.rpc("list_team", { p_tenant: tenant.id });
  const emails = new Map(
    ((team ?? []) as { user_id: string; email: string }[]).map((m) => [m.user_id, m.email])
  );
  const when = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Africa/Tunis",
  });

  const actor = (r: Row) =>
    r.actor_type === "ai"
      ? `🤖 ${t("ai")}`
      : r.actor_type === "system"
        ? `⚙️ ${t("system")}`
        : (r.actor_id && emails.get(r.actor_id)) || t("unknown");

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
          <span>📋</span>
          <span>{t("title")}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Journal d&apos;audit immuable de toutes les actions humaines, IA et système.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t("empty")}</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-slate-500">
                <th className="px-4 py-3 text-start font-bold uppercase tracking-wider">{t("time")}</th>
                <th className="px-4 py-3 text-start font-bold uppercase tracking-wider">{t("actor")}</th>
                <th className="px-4 py-3 text-start font-bold uppercase tracking-wider">{t("action")}</th>
                <th className="px-4 py-3 text-start font-bold uppercase tracking-wider">{t("details")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="align-top hover:bg-slate-50/60 transition">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    {when.format(new Date(r.created_at))}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800" dir="ltr">
                    {actor(r)}
                  </td>
                  <td className="px-4 py-3" dir="ltr">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                      {r.action}
                    </span>
                  </td>
                  <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-slate-500" dir="ltr">
                    {r.diff ? JSON.stringify(r.diff).slice(0, 140) : "—"}
                    {r.entity === "order" && r.entity_id && (
                      <>
                        {" "}
                        ·{" "}
                        <Link href={`/admin/orders/${r.entity_id}`} className="font-bold text-slate-900 underline">
                          Voir
                        </Link>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          {page > 1 && (
            <Link
              href={`/admin/audit?page=${page - 1}`}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 hover:bg-slate-50"
            >
              ← {tc("previous")}
            </Link>
          )}
          <span className="text-slate-500">
            {page} / {pages}
          </span>
          {page < pages && (
            <Link
              href={`/admin/audit?page=${page + 1}`}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 hover:bg-slate-50"
            >
              {tc("next")} →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
