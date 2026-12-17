import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";
import { PromoForm } from "./PromoForm";
import { deletePromoAction, togglePromoAction } from "./actions";

type Row = {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  used_count: number;
  is_active: boolean;
};

export default async function PromotionsPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const t = await getTranslations("admin.promotions");
  const tc = await getTranslations("admin.common");

  const { data } = await supabase
    .from("promotions")
    .select("id, code, type, value, starts_at, ends_at, usage_limit, used_count, is_active")
    .eq("tenant_id", tenant.id)
    .order("code")
    .limit(200);
  const promos = (data ?? []) as Row[];
  const d = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Tunis" });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
          <span>🎟️</span>
          <span>{t("title")}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Créez des codes promotionnels en pourcentage ou montant fixe et suivez leurs utilisations.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <PromoForm />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {promos.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t("empty")}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {promos.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition hover:bg-slate-50/60"
              >
                <span
                  className="rounded-lg bg-slate-900 px-3 py-1 font-mono text-xs font-extrabold text-white"
                  dir="ltr"
                >
                  {p.code}
                </span>
                <span className="font-bold text-sm text-slate-900">
                  {p.type === "percent"
                    ? `−${p.value}%`
                    : `−${formatMillimes(p.value, locale, tenant.currency)}`}
                </span>
                <span className="flex-1 text-xs text-slate-500">
                  {p.starts_at && `${d.format(new Date(p.starts_at))} → `}
                  {p.ends_at ? d.format(new Date(p.ends_at)) : ""}
                  {" · "}
                  {t("used")}: <strong>{p.used_count}</strong>
                  {p.usage_limit ? ` / ${p.usage_limit}` : ""}
                </span>
                <StatusBadge
                  value={p.is_active ? "paid" : "unpaid"}
                  label={p.is_active ? tc("active") : tc("inactive")}
                />
                <form action={togglePromoAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="active" value={p.is_active ? "0" : "1"} />
                  <button className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition">
                    {p.is_active ? t("disable") : t("enable")}
                  </button>
                </form>
                <form action={deletePromoAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition">
                    {tc("delete")}
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
