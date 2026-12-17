import { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { dayEnd, dayStart, parseRange, safeCell } from "@/lib/reports";

type OrderRow = {
  order_number: number; created_at: string; status: string; payment_status: string; payment_method: string;
  subtotal_millimes: number; discount_millimes: number; shipping_millimes: number; tva_millimes: number;
  total_millimes: number; customer_id: string | null; cancel_reason: string | null;
};
const VALID = ["confirmed", "shipped", "delivered"];
const tnd = (m: number) => m / 1000;

export async function GET(req: NextRequest) {
  const { supabase, tenant, userId } = await requireAdmin(["owner", "admin"]);
  const sp = req.nextUrl.searchParams;
  const range = parseRange(sp.get("from"), sp.get("to"));
  if (!range) return new Response("Invalid date range", { status: 400 });
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const type = sp.get("type") === "tva" ? "tva" : "journal";

  // --- data ---
  const [{ data: rates }, { data: summary }] = await Promise.all([
    supabase.rpc("tax_report", { p_tenant: tenant.id, p_from: range.from, p_to: range.to }),
    supabase.rpc("sales_summary", { p_tenant: tenant.id, p_from: range.from, p_to: range.to }),
  ]);
  const taxRows = (rates ?? []) as { tva_rate: number; base_ht: number; tva: number; ttc: number }[];

  const orders: OrderRow[] = [];
  for (let page = 0; page < 20; page++) {
    const { data } = await supabase.from("orders")
      .select("order_number, created_at, status, payment_status, payment_method, subtotal_millimes, discount_millimes, shipping_millimes, tva_millimes, total_millimes, customer_id, cancel_reason")
      .eq("tenant_id", tenant.id).gte("created_at", dayStart(range.from)).lte("created_at", dayEnd(range.to))
      .order("order_number").range(page * 1000, page * 1000 + 999);
    orders.push(...((data ?? []) as OrderRow[]));
    if (!data || data.length < 1000) break;
  }
  const custIds = [...new Set(orders.map((o) => o.customer_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  for (let i = 0; i < custIds.length; i += 200) {
    const { data } = await supabase.from("customers").select("id, full_name").eq("tenant_id", tenant.id).in("id", custIds.slice(i, i + 200));
    (data ?? []).forEach((c: { id: string; full_name: string }) => names.set(c.id, c.full_name));
  }
  const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  const sales = orders.filter((o) => VALID.includes(o.status));
  const cancelled = orders.filter((o) => ["cancelled", "returned"].includes(o.status));

  await logAudit({ tenantId: tenant.id, actorId: userId, action: "report.export", entity: "report", diff: { ...range, format, type } });
  const base = `${tenant.id.slice(0, 8)}_${range.from}_${range.to}`;

  // --- CSV (French Excel friendly: ';' separator, ',' decimals, UTF-8 BOM) ---
  if (format === "csv") {
    const cell = (v: string | number) => {
      const s = typeof v === "number" ? String(v).replace(".", ",") : safeCell(v);
      return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: (string | number)[][] = type === "tva"
      ? [["Taux TVA (%)", "Base HT (TND)", "TVA (TND)", "Total TTC (TND)"],
         ...taxRows.map((r) => [Number(r.tva_rate), tnd(r.base_ht), tnd(r.tva), tnd(r.ttc)])]
      : [["N° commande", "Date", "Client", "Statut", "Paiement", "Mode", "Sous-total TTC", "Remise", "Livraison TTC", "Total HT", "TVA", "Total TTC"],
         ...sales.map((o) => [o.order_number, dateOf(o.created_at), names.get(o.customer_id ?? "") ?? "", o.status, o.payment_status, o.payment_method,
            tnd(o.subtotal_millimes), tnd(o.discount_millimes), tnd(o.shipping_millimes), tnd(o.total_millimes - o.tva_millimes), tnd(o.tva_millimes), tnd(o.total_millimes)])];
    const body = "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
    return new Response(body, { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type === "tva" ? "tva" : "journal-ventes"}_${base}.csv"`,
      "Cache-Control": "no-store",
    } });
  }

  // --- XLSX (4 sheets) ---
  const wb = new ExcelJS.Workbook();
  wb.creator = tenant.name;
  const money = "#,##0.000";
  const header = (ws: ExcelJS.Worksheet) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };

  const s0 = wb.addWorksheet("Résumé");
  const sum = (summary ?? {}) as Record<string, number>;
  s0.columns = [{ width: 38 }, { width: 22 }];
  s0.addRows([
    ["Boutique", safeCell(tenant.name)], ["Période", `${range.from} → ${range.to}`], ["Généré le", new Date().toLocaleString("fr-FR", { timeZone: "Africa/Tunis" })], [],
    ["Commandes comptabilisées (confirmées/expédiées/livrées)", sum.orders ?? 0],
    ["Chiffre d'affaires TTC", tnd(sum.revenue_ttc ?? 0)],
    ["Chiffre d'affaires HT", tnd((sum.revenue_ttc ?? 0) - (sum.tva ?? 0))],
    ["TVA collectée", tnd(sum.tva ?? 0)],
    ["Remises accordées", tnd(sum.discount ?? 0)],
    ["Frais de livraison (TTC)", tnd(sum.shipping ?? 0)],
    [], ["Commandes en attente (non comptabilisées)", sum.pending_count ?? 0],
    ["Commandes annulées / retournées", sum.cancelled_count ?? 0],
    ["Montant annulé / retourné (TTC)", tnd(sum.cancelled_total ?? 0)],
    [], ["Rapport indicatif : à faire valider par votre comptable avant toute déclaration."],
  ]);
  [6, 7, 8, 9, 10, 14].forEach((r) => (s0.getCell(`B${r}`).numFmt = money));

  const s1 = wb.addWorksheet("TVA par taux");
  s1.columns = [{ header: "Taux TVA (%)", width: 14 }, { header: "Base HT", width: 18 }, { header: "TVA", width: 18 }, { header: "Total TTC", width: 18 }];
  taxRows.forEach((r) => s1.addRow([Number(r.tva_rate), tnd(r.base_ht), tnd(r.tva), tnd(r.ttc)]));
  const last = taxRows.length + 1;
  s1.addRow(["Total", { formula: `SUM(B2:B${last})` }, { formula: `SUM(C2:C${last})` }, { formula: `SUM(D2:D${last})` }]).font = { bold: true };
  s1.getColumn(2).numFmt = money; s1.getColumn(3).numFmt = money; s1.getColumn(4).numFmt = money; header(s1);

  const s2 = wb.addWorksheet("Journal des ventes");
  s2.columns = ["N° commande", "Date", "Client", "Statut", "Paiement", "Mode", "Sous-total TTC", "Remise", "Livraison TTC", "Total HT", "TVA", "Total TTC"]
    .map((h, i) => ({ header: h, width: i === 2 ? 28 : 15 }));
  sales.forEach((o) => s2.addRow([o.order_number, dateOf(o.created_at), safeCell(names.get(o.customer_id ?? "")), o.status, o.payment_status, o.payment_method,
    tnd(o.subtotal_millimes), tnd(o.discount_millimes), tnd(o.shipping_millimes), tnd(o.total_millimes - o.tva_millimes), tnd(o.tva_millimes), tnd(o.total_millimes)]));
  [7, 8, 9, 10, 11, 12].forEach((c) => (s2.getColumn(c).numFmt = money)); header(s2);

  const s3 = wb.addWorksheet("Annulations et retours");
  s3.columns = ["N° commande", "Date", "Client", "Statut", "Total TTC", "Motif"].map((h, i) => ({ header: h, width: i === 5 ? 44 : i === 2 ? 28 : 15 }));
  cancelled.forEach((o) => s3.addRow([o.order_number, dateOf(o.created_at), safeCell(names.get(o.customer_id ?? "")), o.status, tnd(o.total_millimes), safeCell(o.cancel_reason)]));
  s3.getColumn(5).numFmt = money; header(s3);

  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="rapport-fiscal_${base}.xlsx"`,
    "Cache-Control": "no-store",
  } });
}
