import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled", "returned"] as const;
const PAGE = 25;

type Row = {
  id: string;
  order_number: number;
  status: string;
  payment_status: string;
  total_millimes: number;
  created_at: string;
  customer_id: string | null;
};

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, tenant, locale, role } = await requireAdmin(["owner", "admin", "staff"]);
  const t = await getTranslations("admin.orders");
  const tc = await getTranslations("admin.common");

  const status = STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));
  const q = /^\d{1,9}$/.test(sp.q ?? "") ? Number(sp.q) : null;

  let query = supabase
    .from("orders")
    .select("id, order_number, status, payment_status, total_millimes, created_at, customer_id", {
      count: "exact",
    })
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("status", status);
  if (q !== null) query = query.eq("order_number", q);
  const { data, count } = await query;
  const orders = (data ?? []) as Row[];

  const ids = [...new Set(orders.map((o) => o.customer_id).filter(Boolean))] as string[];
  const { data: custs } = ids.length
    ? await supabase.from("customers").select("id, full_name").eq("tenant_id", tenant.id).in("id", ids)
    : { data: [] };
  const names = new Map((custs ?? []).map((c: { id: string; full_name: string }) => [c.id, c.full_name]));

  const href = (p: { status?: string; q?: string; page?: number }) => {
    const u = new URLSearchParams();
    if (p.status) u.set("status", p.status);
    if (p.q) u.set("q", p.q);
    if (p.page && p.page > 1) u.set("page", String(p.page));
    const s = u.toString();
    return `/admin/orders${s ? `?${s}` : ""}`;
  };
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const dateFmt = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Tunis",
  });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <span>🛍️</span>
            <span>{t("title")}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {count ?? orders.length}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Suivez, confirmez, expédiez et facturez les commandes de votre boutique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            href="/admin/orders/abandoned"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
          >
            <span>🛒</span>
            <span>Paniers abandonnés</span>
          </Link>
          {(role === "owner" || role === "admin") && (
            <Link
              href="/admin/orders/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black transition"
            >
              <span>+</span>
              <span>{t("new")}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Search & Status Filter Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href={href({})}
            className={`rounded-xl border px-3.5 py-1.5 font-semibold transition ${
              !status
                ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t("filterAll")}
          </Link>
          {STATUSES.map((s) => (
            <Link
              key={s}
              href={href({ status: s })}
              className={`rounded-xl border px-3.5 py-1.5 font-semibold transition ${
                status === s
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t(`status.${s}`)}
            </Link>
          ))}
        </div>

        <form className="flex gap-2" action="">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            inputMode="numeric"
            dir="ltr"
            placeholder={t("searchPlaceholder")}
            className="w-48 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium focus:border-slate-900 focus:outline-none"
          />
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition">
            {tc("search")}
          </button>
        </form>
      </div>

      {/* Orders Table Card */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {orders.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t("empty")}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/admin/orders/${o.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-slate-50/80"
              >
                <span className="w-16 font-mono text-sm font-extrabold text-slate-950" dir="ltr">
                  #{o.order_number}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
                  {(o.customer_id && names.get(o.customer_id)) || "Client invité"}
                </span>
                <span className="text-xs text-slate-500">
                  {dateFmt.format(new Date(o.created_at))}
                </span>
                <span className="font-mono text-sm font-extrabold text-slate-950">
                  {formatMillimes(o.total_millimes, locale, tenant.currency)}
                </span>
                <StatusBadge value={o.payment_status} label={t(`payment.${o.payment_status}`)} />
                <StatusBadge value={o.status} label={t(`status.${o.status}`)} />
              </Link>
            ))}
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          {page > 1 && (
            <Link
              href={href({ status, q: sp.q, page: page - 1 })}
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
              href={href({ status, q: sp.q, page: page + 1 })}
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
