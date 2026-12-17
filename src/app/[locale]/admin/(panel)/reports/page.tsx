import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { parseRange, tunisToday } from "@/lib/reports";

type Summary = {
  orders: number;
  revenue_ttc: number;
  tva: number;
  discount: number;
  shipping: number;
  pending_count: number;
  cancelled_count: number;
  cancelled_total: number;
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "accountant"]);
  const t = await getTranslations("admin.reports");
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  const range = parseRange(sp.from, sp.to) ?? parseRange(null, null)!;
  const invalid = !parseRange(sp.from, sp.to);

  const [{ data: summary }, { data: rates }, { data: top }] = await Promise.all([
    supabase.rpc("sales_summary", { p_tenant: tenant.id, p_from: range.from, p_to: range.to }),
    supabase.rpc("tax_report", { p_tenant: tenant.id, p_from: range.from, p_to: range.to }),
    supabase.rpc("top_products", { p_tenant: tenant.id, p_from: range.from, p_to: range.to, p_limit: 10 }),
  ]);

  const s = (summary ?? {}) as Partial<Summary>;
  const taxRows = (rates ?? []) as { tva_rate: number; base_ht: number; tva: number; ttc: number }[];
  const topRows = (top ?? []) as { name: string; qty: number; revenue: number }[];
  const maxTopRev = Math.max(...topRows.map((p) => p.revenue), 1);
  const qs = `from=${range.from}&to=${range.to}`;
  const dl = `/${locale}/admin/reports/export`;

  return (
    <div className="space-y-7 pb-12 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <span>📈</span>
            <span>{t("title")}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {t("disclaimer")}
          </p>
        </div>

        <form className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600">
            <span>{t("from")}</span>
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              max={tunisToday()}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-600">
            <span>{t("to")}</span>
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              max={tunisToday()}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            />
          </label>
          <button className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-black transition">
            {t("apply")}
          </button>
        </form>
      </div>

      {invalid && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {t("invalidRange")}
        </p>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card icon="💰" label={t("revenueTTC")} value={money(s.revenue_ttc ?? 0)} accent="text-slate-950" />
        <Card icon="🧾" label={t("revenueHT")} value={money((s.revenue_ttc ?? 0) - (s.tva ?? 0))} accent="text-slate-800" />
        <Card icon="⚖️" label={t("tvaCollected")} value={money(s.tva ?? 0)} accent="text-indigo-700" />
        <Card icon="🛍️" label={t("orders")} value={String(s.orders ?? 0)} accent="text-emerald-700" />
        <Card icon="🎟️" label={t("discounts")} value={money(s.discount ?? 0)} accent="text-amber-700" />
        <Card icon="⏳" label={t("pending")} value={String(s.pending_count ?? 0)} accent="text-amber-600" />
        <Card
          icon="↩️"
          label={t("cancelled")}
          value={`${s.cancelled_count ?? 0} · ${money(s.cancelled_total ?? 0)}`}
          accent="text-rose-700"
        />
      </div>

      {/* TVA Breakdown Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <h2 className="font-bold text-sm text-slate-900 uppercase tracking-wider">{t("byRate")}</h2>
        {taxRows.length === 0 ? (
          <p className="text-xs text-slate-400">{t("noData")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-start text-slate-500">
                  <th className="py-2.5 text-start font-bold uppercase">{t("rate")}</th>
                  <th className="py-2.5 text-end font-bold uppercase">{t("base")}</th>
                  <th className="py-2.5 text-end font-bold uppercase">{t("tva")}</th>
                  <th className="py-2.5 text-end font-bold uppercase">{t("ttc")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {taxRows.map((r) => (
                  <tr key={r.tva_rate} className="hover:bg-slate-50/60">
                    <td className="py-3 font-bold text-slate-900">{Number(r.tva_rate)}%</td>
                    <td className="py-3 text-end font-mono text-slate-700">{money(r.base_ht)}</td>
                    <td className="py-3 text-end font-mono font-semibold text-indigo-700">{money(r.tva)}</td>
                    <td className="py-3 text-end font-mono font-extrabold text-slate-950">{money(r.ttc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Top Products with visual bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <h2 className="font-bold text-sm text-slate-900 uppercase tracking-wider">{t("top")}</h2>
        {topRows.length === 0 ? (
          <p className="text-xs text-slate-400">{t("noData")}</p>
        ) : (
          <div className="space-y-3">
            {topRows.map((p, i) => {
              const pct = Math.max(6, Math.round((p.revenue / maxTopRev) * 100));
              return (
                <div key={p.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-slate-800 truncate">
                      <span className="inline-block w-6 font-bold text-slate-400">{i + 1}.</span>
                      {p.name}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-600">
                        × {p.qty}
                      </span>
                      <span className="font-mono font-extrabold text-slate-950">{money(p.revenue)}</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-slate-900" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Downloads */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
        <h2 className="font-bold text-sm text-slate-900 uppercase tracking-wider">{t("download")}</h2>
        <div className="flex flex-wrap gap-3">
          <a
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
            href={`${dl}?${qs}&format=xlsx`}
          >
            <span>📊</span>
            <span>{t("exportXlsx")}</span>
          </a>
          <a
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
            href={`${dl}?${qs}&format=csv&type=tva`}
          >
            <span>📄</span>
            <span>{t("exportCsvTva")}</span>
          </a>
          <a
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
            href={`${dl}?${qs}&format=csv&type=journal`}
          >
            <span>📋</span>
            <span>{t("exportCsvJournal")}</span>
          </a>
        </div>
      </section>
    </div>
  );
}

function Card({
  icon,
  label,
  value,
  accent,
}: {
  icon: string;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
        <span>{label}</span>
        <span className="text-base">{icon}</span>
      </div>
      <div className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold ${accent}`}>{value}</div>
    </div>
  );
}
