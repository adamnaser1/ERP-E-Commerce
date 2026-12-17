import { notFound } from "next/navigation";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { PrintButton } from "@/components/PrintButton";

function BarcodeSvg({ code }: { code: string }) {
  // Deterministic visual barcode bars from order code characters
  const bars: { x: number; w: number }[] = [];
  let x = 4;
  // Start guard
  bars.push({ x, w: 2 }, { x: x + 4, w: 1 });
  x += 8;
  for (let i = 0; i < code.length; i++) {
    const c = code.charCodeAt(i);
    for (let b = 0; b < 4; b++) {
      const w = ((c >> b) & 1) === 1 ? 3 : 1.5;
      bars.push({ x, w });
      x += w + (((c >> (b + 2)) & 1) === 1 ? 2.5 : 1.5);
    }
  }
  // End guard
  bars.push({ x, w: 1 }, { x: x + 3, w: 2 });
  const totalWidth = Math.max(x + 8, 120);

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 44`}
      className="h-12 w-full max-w-[260px] mx-auto"
      aria-label={`Code-barres ${code}`}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={2} width={b.w} height={36} fill="#000" />
      ))}
    </svg>
  );
}

export default async function ShippingLabelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  const [{ data: order }, { data: items }, { data: cust }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_number, status, payment_method, payment_status, total_millimes, shipping_address, created_at, customer_id")
      .eq("id", id)
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    supabase
      .from("order_items")
      .select("id, name_snapshot, quantity")
      .eq("order_id", id)
      .eq("tenant_id", tenant.id),
    supabase
      .from("customers")
      .select("id, full_name, phone")
      .eq("tenant_id", tenant.id)
      .limit(1)
      .maybeSingle(),
  ]);

  if (!order) notFound();

  let customerName = cust?.full_name ?? "Client";
  let customerPhone = cust?.phone ?? "";
  if (order.customer_id) {
    const { data: c } = await supabase
      .from("customers")
      .select("full_name, phone")
      .eq("id", order.customer_id)
      .eq("tenant_id", tenant.id)
      .maybeSingle();
    if (c) {
      customerName = c.full_name;
      customerPhone = c.phone;
    }
  }

  const addr = (order.shipping_address ?? {}) as {
    address?: string;
    city?: string;
    governorate?: string;
    phone?: string;
    notes?: string;
  };
  const phone = addr.phone || customerPhone;
  const isCodUnpaid = order.payment_method === "cod" && order.payment_status !== "paid";
  const barcodeText = `ORD-${String(order.order_number).padStart(6, "0")}`;
  const totalQty = (items ?? []).reduce((s, i) => s + (i.quantity || 0), 0);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/admin/orders/${id}`} className="text-xs font-semibold text-slate-500 hover:text-slate-900">
          ← Retour à la commande #{order.order_number}
        </Link>
        <PrintButton label="Imprimer l'étiquette" />
      </div>

      {/* Printable Shipping Label Card (100x150mm proportion) */}
      <article className="mx-auto w-full max-w-md rounded-2xl border-2 border-black bg-white p-6 text-black shadow-md print:max-w-none print:rounded-none print:shadow-none">
        {/* Header: Sender + Order # */}
        <div className="flex items-start justify-between border-b-2 border-black pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Expéditeur</p>
            <h1 className="font-heading text-lg font-black uppercase tracking-wider">{tenant.name}</h1>
          </div>
          <div className="text-end">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Commande</p>
            <p className="font-mono text-xl font-black" dir="ltr">#{order.order_number}</p>
          </div>
        </div>

        {/* Recipient Block */}
        <div className="border-b-2 border-black py-4 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Destinataire</p>
          <p className="text-base font-extrabold">{customerName}</p>
          {phone && (
            <p className="font-mono text-sm font-bold" dir="ltr">
              📞 {phone}
            </p>
          )}
          <p className="text-xs leading-relaxed">
            {addr.address || "—"}
            {(addr.city || addr.governorate) && (
              <>
                <br />
                <strong className="uppercase">
                  {[addr.city, addr.governorate].filter(Boolean).join(" · ")}
                </strong>
              </>
            )}
          </p>
          {addr.notes && (
            <p className="mt-1 rounded border border-dashed border-slate-400 bg-slate-50 px-2.5 py-1 text-[11px] italic">
              Note : {addr.notes}
            </p>
          )}
        </div>

        {/* Payment / COD Box */}
        <div className="grid grid-cols-2 border-b-2 border-black py-3 text-center">
          <div className="border-e border-black/30 px-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Paiement</p>
            <p className="text-sm font-black uppercase mt-0.5">
              {isCodUnpaid ? "À la livraison (COD)" : "Déjà payée ✓"}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Montant à encaisser</p>
            <p className="font-mono text-base font-black mt-0.5" dir="ltr">
              {isCodUnpaid ? money(order.total_millimes) : "0,000"}
            </p>
          </div>
        </div>

        {/* Contents */}
        <div className="border-b-2 border-black py-3 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Contenu ({totalQty} article{totalQty > 1 ? "s" : ""})
          </p>
          <ul className="text-xs space-y-0.5">
            {(items ?? []).map((item) => (
              <li key={item.id} className="flex justify-between gap-2">
                <span className="truncate">{item.name_snapshot}</span>
                <span className="font-bold shrink-0">×{item.quantity}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Barcode */}
        <div className="pt-4 text-center space-y-1">
          <BarcodeSvg code={barcodeText} />
          <p className="font-mono text-xs font-bold tracking-[0.2em]" dir="ltr">
            {barcodeText}
          </p>
        </div>
      </article>
    </div>
  );
}
