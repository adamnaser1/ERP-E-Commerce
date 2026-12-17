import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { PrintButton } from "@/components/PrintButton";
import { issueInvoiceAction } from "../../actions";

type Snap = {
  seller: { name: string; legal_name: string; tax_id: string | null; trade_register: string | null; address: string | null; phone: string | null; email: string | null; footer: string | null };
  customer: { name: string; phone: string | null; email: string | null; address: string | null; city: string | null; governorate: string | null };
  order_number: number; order_date: string; payment_method: string;
  lines: { name: string; qty: number; unit_ttc: number; tva_rate: number; discount: number; ht: number; tva: number; ttc: number }[];
  shipping: { ttc: number; ht: number; tva: number; rate: number };
  tva_by_rate: { rate: number; ht: number; tva: number; ttc: number }[];
  totals: { subtotal: number; discount: number; shipping: number; ht: number; tva: number; ttc: number; timbre: number; net_to_pay: number };
  credit_note_for?: string;
};
const ERRORS = ["seller_incomplete", "invalid_status", "forbidden", "not_found", "failed"];

export default async function InvoicePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const kind = sp.kind === "credit_note" ? "credit_note" : "invoice";

  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const t = await getTranslations("admin.invoice");
  const tm = await getTranslations("admin.orders.method");
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  const { data: inv } = await supabase.from("invoices").select("number, kind, issued_at, snapshot")
    .eq("order_id", id).eq("tenant_id", tenant.id).eq("kind", kind).maybeSingle();

  if (!inv) {
    if (kind === "credit_note") notFound();
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <Link href={`/admin/orders/${id}`} className="text-sm underline">← {t("backToOrder")}</Link>
        <h1 className="font-heading text-3xl">{t("title")}</h1>
        {sp.error && ERRORS.includes(sp.error) && <p role="alert" className="rounded-theme bg-red-50 p-3 text-sm text-red-700">{t(`errors.${sp.error}`)}</p>}
        <p className="text-sm text-foreground/70">{t("issueHint")}</p>
        <form action={issueInvoiceAction}>
          <input type="hidden" name="orderId" value={id} />
          <button className="rounded-theme bg-primary px-6 py-2 text-on-primary">{t("issue")}</button>
        </form>
        <Link href="/admin/settings" className="text-sm underline">{t("goSettings")}</Link>
      </div>
    );
  }

  const s = inv.snapshot as Snap;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Africa/Tunis" });
  const isCredit = inv.kind === "credit_note";
  const cell = "px-2 py-1";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/admin/orders/${id}`} className="text-sm underline">← {t("backToOrder")}</Link>
        <PrintButton label={t("print")} />
      </div>

      <article className="mx-auto w-full max-w-3xl rounded-theme border bg-white p-8 text-sm text-black print:max-w-none print:border-0 print:p-0">
        <header className="flex flex-wrap justify-between gap-6">
          <div>
            <p className="text-lg font-semibold">{s.seller.legal_name}</p>
            {s.seller.address && <p>{s.seller.address}</p>}
            {s.seller.phone && <p dir="ltr">{s.seller.phone}</p>}
            {s.seller.email && <p dir="ltr">{s.seller.email}</p>}
            {s.seller.tax_id && <p>{t("taxId")}: <span dir="ltr">{s.seller.tax_id}</span></p>}
            {s.seller.trade_register && <p>{t("tradeRegister")}: <span dir="ltr">{s.seller.trade_register}</span></p>}
          </div>
          <div className="text-end">
            <p className="text-2xl font-semibold">{isCredit ? t("creditNoteTitle") : t("title")}</p>
            <p dir="ltr" className="font-mono text-base">{inv.number}</p>
            <p>{date.format(new Date(inv.issued_at))}</p>
            <p>{t("orderRef")} #{s.order_number}</p>
            {isCredit && s.credit_note_for && <p>{t("creditNoteFor")} <span dir="ltr">{s.credit_note_for}</span></p>}
          </div>
        </header>

        <section className="mt-6">
          <p className="text-xs uppercase text-black/50">{t("billTo")}</p>
          <p className="font-medium">{s.customer.name}</p>
          {s.customer.address && <p>{s.customer.address}</p>}
          <p>{[s.customer.city, s.customer.governorate].filter(Boolean).join(", ")}</p>
          {s.customer.phone && <p dir="ltr">{s.customer.phone}</p>}
        </section>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse">
            <thead><tr className="border-y bg-black/5">
              <th className={`${cell} text-start`}>{t("designation")}</th><th className={`${cell} text-end`}>{t("qty")}</th>
              <th className={`${cell} text-end`}>{t("unitPrice")}</th><th className={`${cell} text-end`}>{t("tvaRate")}</th>
              <th className={`${cell} text-end`}>{t("ht")}</th><th className={`${cell} text-end`}>{t("ttc")}</th>
            </tr></thead>
            <tbody>
              {s.lines.map((l, i) => (
                <tr key={i} className="border-b">
                  <td className={cell}>{l.name}</td><td className={`${cell} text-end`}>{l.qty}</td>
                  <td className={`${cell} text-end`}>{money(l.unit_ttc)}</td><td className={`${cell} text-end`}>{Number(l.tva_rate)}%</td>
                  <td className={`${cell} text-end`}>{money(l.ht)}</td><td className={`${cell} text-end`}>{money(l.ttc)}</td>
                </tr>
              ))}
              {s.shipping.ttc > 0 && (
                <tr className="border-b">
                  <td className={cell}>{t("shipping")}</td><td className={`${cell} text-end`}>1</td>
                  <td className={`${cell} text-end`}>{money(s.shipping.ttc)}</td><td className={`${cell} text-end`}>{Number(s.shipping.rate)}%</td>
                  <td className={`${cell} text-end`}>{money(s.shipping.ht)}</td><td className={`${cell} text-end`}>{money(s.shipping.ttc)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <table className="h-fit text-xs">
            <caption className="pb-1 text-start font-medium">{t("recap")}</caption>
            <thead><tr className="border-b"><th className="text-start">{t("tvaRate")}</th><th className="text-end">{t("base")}</th><th className="text-end">{t("tva")}</th></tr></thead>
            <tbody>{s.tva_by_rate.map((r) => (
              <tr key={r.rate}><td>{Number(r.rate)}%</td><td className="text-end">{money(r.ht)}</td><td className="text-end">{money(r.tva)}</td></tr>
            ))}</tbody>
          </table>
          <dl className="grid grid-cols-2 gap-y-1">
            <dt>{t("subtotal")}</dt><dd className="text-end">{money(s.totals.subtotal)}</dd>
            {s.totals.discount > 0 && <><dt>{t("discount")}</dt><dd className="text-end">−{money(s.totals.discount)}</dd></>}
            <dt>{t("shipping")}</dt><dd className="text-end">{money(s.totals.shipping)}</dd>
            <dt>{t("ht")}</dt><dd className="text-end">{money(s.totals.ht)}</dd>
            <dt>{t("tva")}</dt><dd className="text-end">{money(s.totals.tva)}</dd>
            <dt>{t("ttc")}</dt><dd className="text-end">{money(s.totals.ttc)}</dd>
            {s.totals.timbre > 0 && <><dt>{t("timbre")}</dt><dd className="text-end">{money(s.totals.timbre)}</dd></>}
            <dt className="border-t pt-1 font-semibold">{t("netToPay")}</dt>
            <dd className="border-t pt-1 text-end font-semibold">{isCredit ? "−" : ""}{money(s.totals.net_to_pay)}</dd>
          </dl>
        </div>

        <p className="mt-6 text-xs text-black/60">{t("paymentMethod")}: {tm(s.payment_method)}</p>
        {s.seller.footer && <p className="mt-4 whitespace-pre-line border-t pt-3 text-xs text-black/60">{s.seller.footer}</p>}
      </article>
    </div>
  );
}
