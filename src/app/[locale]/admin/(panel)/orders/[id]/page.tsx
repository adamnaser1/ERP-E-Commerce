import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { StatusBadge } from "@/components/StatusBadge";
import { GOVERNORATES } from "@/lib/shop/governorates";
import { advanceOrderAction, cancelOrderAction, markPaidOrderAction, updateOrderTrackingAction } from "../actions";

const ERRORS = ["invalid_transition", "forbidden", "reason_required", "not_found", "failed"];
const NEXT: Record<string, "confirmed" | "shipped" | "delivered" | undefined> = {
  pending: "confirmed",
  confirmed: "shipped",
  shipped: "delivered",
};

type Item = {
  id: string;
  name_snapshot: string;
  quantity: number;
  unit_price_millimes: number;
  discount_millimes: number;
  line_ht_millimes: number;
  line_tva_millimes: number;
  tva_rate: number;
};

export default async function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase, tenant, locale, role } = await requireAdmin();
  const t = await getTranslations("admin.orders");
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  const { data: o } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  if (!o) notFound();

  const [{ data: cust }, { data: items }, { data: docs }, { data: paymentRow }, { data: trackingEvents }] = await Promise.all([
    o.customer_id
      ? supabase
          .from("customers")
          .select("full_name, phone, email")
          .eq("id", o.customer_id)
          .eq("tenant_id", tenant.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("order_items")
      .select("id, name_snapshot, quantity, unit_price_millimes, discount_millimes, line_ht_millimes, line_tva_millimes, tva_rate")
      .eq("order_id", id)
      .eq("tenant_id", tenant.id),
    supabase
      .from("invoices")
      .select("number, kind")
      .eq("order_id", id)
      .eq("tenant_id", tenant.id),
    supabase
      .from("payments")
      .select("provider, provider_ref, status, amount_millimes, created_at, raw_payload")
      .eq("order_id", id)
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    supabase
      .from("order_tracking_events")
      .select("id, location_name, city, governorate, status_note, courier_name, tracking_code, created_at")
      .eq("order_id", id)
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const invoice = (docs ?? []).find((d: { kind: string }) => d.kind === "invoice") as
    | { number: string }
    | undefined;
  const credit = (docs ?? []).find((d: { kind: string }) => d.kind === "credit_note") as
    | { number: string }
    | undefined;
  const lines = (items ?? []) as Item[];
  const addr = (o.shipping_address ?? {}) as Record<string, string>;
  const canManage = role === "owner" || role === "admin";
  const next = NEXT[o.status];
  const when = new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Tunis",
  });
  const totalHt = o.total_millimes - o.tva_millimes;

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      <div className="border-b border-slate-200 pb-5 space-y-2">
        <Link href="/admin/orders" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
          ← {t("title")}
        </Link>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950" dir="ltr">
            #{o.order_number}
          </h1>
          <StatusBadge value={o.status} label={t(`status.${o.status}`)} />
          <StatusBadge value={o.payment_status} label={t(`payment.${o.payment_status}`)} />
          <span className="text-xs font-medium text-slate-500">
            {when.format(new Date(o.created_at))} ·{" "}
            {t.has(`method.${o.payment_method}`)
              ? t(`method.${o.payment_method}`)
              : o.payment_method}
          </span>
        </div>
      </div>

      {error && ERRORS.includes(error) && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          ⚠️ {t(`errors.${error}`)}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-1.5">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            👤 {t("customerInfo")}
          </h2>
          <p className="font-bold text-slate-900">{cust?.full_name ?? "—"}</p>
          <p className="text-xs text-slate-600" dir="ltr">
            {cust?.phone}
          </p>
          {cust?.email && (
            <p className="text-xs text-slate-600" dir="ltr">
              {cust.email}
            </p>
          )}
          <p className="mt-3 text-xs text-slate-700">{addr.address}</p>
          <p className="text-xs font-medium text-slate-600">
            {[addr.city, addr.governorate].filter(Boolean).join(", ")}
          </p>
          {addr.notes && <p className="mt-1 text-xs italic text-slate-500">{addr.notes}</p>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            💰 {t("totals")}
          </h2>
          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-slate-600">{t("subtotal")}</dt>
            <dd className="text-end font-mono font-semibold text-slate-900">{money(o.subtotal_millimes)}</dd>
            {o.discount_millimes > 0 && (
              <>
                <dt className="text-emerald-700">
                  {t("discount")}
                  {o.promo_code && ` (${o.promo_code})`}
                </dt>
                <dd className="text-end font-mono font-bold text-emerald-700">−{money(o.discount_millimes)}</dd>
              </>
            )}
            <dt className="text-slate-600">{t("shipping")}</dt>
            <dd className="text-end font-mono text-slate-900">{money(o.shipping_millimes)}</dd>
            <dt className="text-slate-400">{t("totalHT")}</dt>
            <dd className="text-end font-mono text-slate-400">{money(totalHt)}</dd>
            <dt className="text-slate-400">{t("tva")}</dt>
            <dd className="text-end font-mono text-slate-400">{money(o.tva_millimes)}</dd>
            <dt className="border-t border-slate-100 pt-2 font-bold text-sm text-slate-950">{t("totalTTC")}</dt>
            <dd className="border-t border-slate-100 pt-2 text-end font-mono font-extrabold text-sm text-slate-950">
              {money(o.total_millimes)}
            </dd>
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
          📦 {t("items")}
        </h2>
        <ul className="divide-y divide-slate-100 text-xs">
          {lines.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-2 py-3">
              <span className="min-w-0 flex-1 font-semibold text-slate-900">
                {l.name_snapshot} <span className="text-slate-400">× {l.quantity}</span>
              </span>
              <span className="text-slate-500" dir="ltr">
                {money(l.unit_price_millimes)} · TVA {Number(l.tva_rate)}%
              </span>
              <span className="font-mono font-extrabold text-slate-950">
                {money(l.line_ht_millimes + l.line_tva_millimes)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Live Package Location & Courier Tracking Manager */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <span>📍</span>
              <span>Localisation & Suivi du Colis</span>
            </h2>
            {o.current_location && (
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                Position actuelle : {o.current_location}
                {o.current_governorate ? ` (${o.current_governorate})` : ""}
              </p>
            )}
          </div>
          {o.tracking_code && (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-[11px] font-bold text-slate-800">
              {o.courier_name ? `${o.courier_name} · ` : ""}#{o.tracking_code}
            </span>
          )}
        </div>

        <form action={updateOrderTrackingAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <input type="hidden" name="orderId" value={o.id} />
          <label className="space-y-1 font-semibold text-slate-700">
            <span>Position / Étape actuelle *</span>
            <input
              name="locationName"
              required
              minLength={2}
              maxLength={160}
              defaultValue={o.current_location ?? ""}
              placeholder="Ex : Centre de tri Sfax / En tournée"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            />
          </label>

          <label className="space-y-1 font-semibold text-slate-700">
            <span>Gouvernorat (GPS carte)</span>
            <select
              name="governorate"
              defaultValue={o.current_governorate ?? addr.governorate ?? ""}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            >
              <option value="">— Choisir —</option>
              {GOVERNORATES.map((g) => (
                <option key={g.fr} value={g.fr}>
                  {g.fr}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 font-semibold text-slate-700">
            <span>Ville / Délégation</span>
            <input
              name="city"
              maxLength={100}
              defaultValue={o.current_city ?? ""}
              placeholder="Ex : Skhira, Ennasr..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            />
          </label>

          <label className="space-y-1 font-semibold text-slate-700">
            <span>Transporteur / Livreur</span>
            <input
              name="courierName"
              maxLength={100}
              defaultValue={o.courier_name ?? ""}
              placeholder="Ex : Aramex, First Delivery, Interne"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            />
          </label>

          <label className="space-y-1 font-semibold text-slate-700">
            <span>Code de suivi (Tracking)</span>
            <input
              name="trackingCode"
              maxLength={100}
              defaultValue={o.tracking_code ?? ""}
              placeholder="Ex : TN-2026-0070"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-mono font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            />
          </label>

          <label className="space-y-1 font-semibold text-slate-700">
            <span>Note client (optionnel)</span>
            <input
              name="statusNote"
              maxLength={300}
              placeholder="Ex : Le livreur passera entre 14h et 17h"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button className="rounded-xl bg-[#0F7C7C] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0d6b6b] transition">
              📍 Mettre à jour la position
            </button>
          </div>
        </form>

        {trackingEvents && trackingEvents.length > 0 && (
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Historique des étapes ({trackingEvents.length})
            </p>
            <ul className="space-y-1.5 text-xs">
              {(trackingEvents as Array<{
                id: string;
                location_name: string;
                city: string | null;
                governorate: string | null;
                status_note: string | null;
                created_at: string;
              }>).map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                  <div>
                    <span className="font-bold text-slate-900">{ev.location_name}</span>
                    {(ev.city || ev.governorate) && (
                      <span className="text-slate-500 ms-1.5">
                        ({[ev.city, ev.governorate].filter(Boolean).join(", ")})
                      </span>
                    )}
                    {ev.status_note && <p className="text-[11px] text-slate-500">{ev.status_note}</p>}
                  </div>
                  <span className="text-[11px] text-slate-400">{when.format(new Date(ev.created_at))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Online Payment Details Card */}
      {paymentRow && (
        <section className="rounded-theme border bg-background p-4">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-border/40">
            <h2 className="font-medium">Transaction & Passerelle</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                paymentRow.status === "paid"
                  ? "bg-emerald-100 text-emerald-800"
                  : paymentRow.status === "failed"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-100 text-amber-800"
              }`}
            >
              {paymentRow.status === "paid"
                ? "Payé ✓"
                : paymentRow.status === "failed"
                  ? "Échec"
                  : "En attente"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-foreground/60">Passerelle de paiement</dt>
            <dd className="font-semibold uppercase">{paymentRow.provider}</dd>
            <dt className="text-foreground/60">Référence de transaction</dt>
            <dd dir="ltr" className="font-mono text-xs">{paymentRow.provider_ref}</dd>
            <dt className="text-foreground/60">Montant de la transaction</dt>
            <dd className="font-semibold">{money(paymentRow.amount_millimes)}</dd>
            <dt className="text-foreground/60">Date d&apos;initiation</dt>
            <dd>{when.format(new Date(paymentRow.created_at))}</dd>
          </dl>
          {paymentRow.status === "paid" && (
            <p className="mt-3 text-xs text-foreground/60 border-t pt-2">
              Note de remboursement : pour effectuer un remboursement, accédez au tableau de bord {paymentRow.provider} avec la référence ci-dessus.
            </p>
          )}
        </section>
      )}

      {/* Manual Mark as Paid */}
      {canManage && o.payment_status !== "paid" && (
        <details className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <summary className="cursor-pointer text-xs font-bold text-slate-900 hover:underline">
            💳 Marquer comme payé manuellement (Virement / Espèces)
          </summary>
          <form action={markPaidOrderAction} className="mt-4 flex flex-col gap-3">
            <input type="hidden" name="orderId" value={o.id} />
            <label className="text-xs font-bold text-slate-700">
              Raison / Preuve de règlement *
              <input
                name="reason"
                required
                minLength={3}
                maxLength={300}
                placeholder="Ex: Virement bancaire reçu sur compte bancaire, réf #TRF-987"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </label>
            <button className="self-start rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition">
              ✓ Confirmer le règlement
            </button>
          </form>
        </details>
      )}

      {canManage &&
        ["confirmed", "shipped", "delivered", "cancelled", "returned"].includes(o.status) &&
        (invoice || o.status !== "cancelled") && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <Link
              href={`/admin/orders/${o.id}/invoice`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-slate-800 shadow-2xs hover:bg-slate-900 hover:text-white transition"
            >
              🧾 {invoice ? `${t("invoice")} ${invoice.number}` : t("issueInvoice")}
            </Link>
            <Link
              href={`/admin/orders/${o.id}/label`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-slate-800 shadow-2xs hover:bg-slate-900 hover:text-white transition"
            >
              🏷️ Étiquette de livraison
            </Link>
            {credit && (
              <Link
                href={`/admin/orders/${o.id}/invoice?kind=credit_note`}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-slate-800 shadow-2xs hover:bg-slate-900 hover:text-white transition"
              >
                📄 {t("creditNote")} {credit.number}
              </Link>
            )}
          </div>
        )}

      {o.cancelled_at && (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
          {t("cancelledOn", { date: when.format(new Date(o.cancelled_at)) })} — {o.cancel_reason}
          {o.payment_status === "refunded" && (
            <>
              <br />
              {t("refundNote")}
            </>
          )}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {next && (
          <form action={advanceOrderAction}>
            <input type="hidden" name="orderId" value={o.id} />
            <input type="hidden" name="to" value={next} />
            <button className="rounded-xl bg-slate-950 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black transition">
              {t(`advance.${next}`)}
            </button>
          </form>
        )}

        {canManage && ["pending", "confirmed", "shipped", "delivered"].includes(o.status) && (
          <form
            action={cancelOrderAction}
            className="flex max-w-xl flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-2xs"
          >
            <input type="hidden" name="orderId" value={o.id} />
            <input
              type="hidden"
              name="kind"
              value={o.status === "delivered" ? "returned" : "cancelled"}
            />
            <label className="text-xs font-bold text-rose-800">
              {o.status === "delivered" ? t("markReturned") : t("cancelOrder")}
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={2}
                placeholder={t("reasonPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-xs font-normal text-slate-900 focus:border-rose-500 focus:outline-none"
              />
            </label>
            <p className="text-[11px] text-rose-700/80">{t("stockBackNote")}</p>
            <button className="self-start rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition">
              {o.status === "delivered" ? t("markReturned") : t("cancelOrder")}
            </button>
          </form>
        )}

        {o.status === "shipped" && canManage && (
          <form
            action={cancelOrderAction}
            className="flex max-w-xl flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <input type="hidden" name="orderId" value={o.id} />
            <input type="hidden" name="kind" value="returned" />
            <label className="text-xs font-bold text-slate-800">
              {t("markReturned")}
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={2}
                placeholder={t("reasonPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-normal focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </label>
            <button className="self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition">
              {t("markReturned")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
