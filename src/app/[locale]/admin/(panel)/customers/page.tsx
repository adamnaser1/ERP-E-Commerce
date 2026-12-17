import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";

const PAGE = 25;
type Row = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  orders_count: number;
  spent_millimes: number;
  last_order_at: string | null;
  total_count: number;
};

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff", "accountant"]);
  const t = await getTranslations("admin.customers");
  const tc = await getTranslations("admin.common");
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));
  const q = (sp.q ?? "").trim().slice(0, 60);

  const { data } = await supabase.rpc("customer_list", {
    p_tenant: tenant.id,
    p_q: q || null,
    p_limit: PAGE,
    p_offset: (page - 1) * PAGE,
  });
  const rows = (data ?? []) as Row[];
  const totalCount = rows[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(totalCount / PAGE));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Tunis" });
  const href = (p: number) =>
    `/admin/customers?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(p > 1 ? { page: String(p) } : {}),
    })}`;

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <span>👥</span>
            <span>{t("title")}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {totalCount}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Historique d&apos;achats, coordonnées et fidélité de vos clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/customers/loyalty"
            className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
          >
            🎁 Fidélité
          </Link>
          <form className="flex gap-2">
            <input
              name="q"
              defaultValue={q}
              placeholder={t("searchPlaceholder")}
              className="w-64 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium focus:border-slate-900 focus:outline-none"
            />
            <button className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white hover:bg-black transition">
              {tc("search")}
            </button>
          </form>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t("empty")}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((c) => (
              <Link
                key={c.id}
                href={`/admin/customers/${c.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-slate-50/80"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                  {c.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{c.full_name}</p>
                  <p className="text-xs text-slate-500" dir="ltr">
                    {c.phone}
                    {c.email ? ` · ${c.email}` : ""}
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                  {c.orders_count} {t("orders")}
                </span>
                <span className="font-mono text-sm font-extrabold text-slate-950">
                  {formatMillimes(c.spent_millimes, locale, tenant.currency)}
                </span>
                <span className="text-xs text-slate-400">
                  {c.last_order_at ? date.format(new Date(c.last_order_at)) : "—"}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          {page > 1 && (
            <Link
              href={href(page - 1)}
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
              href={href(page + 1)}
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
