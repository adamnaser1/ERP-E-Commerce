import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff", "accountant"]);
  const t = await getTranslations("admin.customers");
  const to = await getTranslations("admin.orders");

  const { data: c } = await supabase
    .from("customers")
    .select("id, full_name, phone, email, created_at")
    .eq("id", id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!c) notFound();

  const { data: orders } = await supabase
    .from("orders")
    .select("id, order_number, status, total_millimes, created_at")
    .eq("customer_id", id)
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Tunis" });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="border-b border-slate-200 pb-5 space-y-2">
        <Link href="/admin/customers" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
          ← {t("title")}
        </Link>
        <div className="flex items-center gap-3 pt-1">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-slate-900 text-base font-bold text-white">
            {c.full_name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
              {c.full_name}
            </h1>
            <p className="text-xs text-slate-500" dir="ltr">
              {c.phone}
              {c.email ? ` · ${c.email}` : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t("ordersOf")}</h2>
        </div>
        {(orders ?? []).length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">—</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {(orders ?? []).map(
              (o: { id: string; order_number: number; status: string; total_millimes: number; created_at: string }) => (
                <Link
                  key={o.id}
                  href={`/admin/orders/${o.id}`}
                  className="flex flex-wrap items-center gap-4 px-5 py-3.5 hover:bg-slate-50/80 transition"
                >
                  <span className="w-16 font-mono font-extrabold text-slate-950" dir="ltr">
                    #{o.order_number}
                  </span>
                  <span className="flex-1 text-xs text-slate-500">
                    {date.format(new Date(o.created_at))}
                  </span>
                  <span className="font-mono text-sm font-extrabold text-slate-950">
                    {formatMillimes(o.total_millimes, locale, tenant.currency)}
                  </span>
                  <StatusBadge value={o.status} label={to(`status.${o.status}`)} />
                </Link>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
