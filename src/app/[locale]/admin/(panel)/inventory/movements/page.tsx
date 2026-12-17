import "server-only";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMillimes } from "@/lib/money";

interface Props {
  searchParams: Promise<{
    kind?: string;
    locationId?: string;
  }>;
}

const KIND_LABELS: Record<string, { label: string; color: string }> = {
  initial: { label: "Initialisation", color: "bg-blue-100 text-blue-800" },
  purchase_receipt: { label: "Réception Achat", color: "bg-emerald-100 text-emerald-800" },
  sale: { label: "Vente Client", color: "bg-purple-100 text-purple-800" },
  sale_return: { label: "Retour Vente", color: "bg-teal-100 text-teal-800" },
  cancel_restock: { label: "Annulation Commande", color: "bg-indigo-100 text-indigo-800" },
  adjustment: { label: "Ajustement Manuel", color: "bg-amber-100 text-amber-800" },
  stocktake: { label: "Écart d'Inventaire", color: "bg-orange-100 text-orange-800" },
  transfer_in: { label: "Transfert Entrant", color: "bg-cyan-100 text-cyan-800" },
  transfer_out: { label: "Transfert Sortant", color: "bg-rose-100 text-rose-800" },
  loss: { label: "Perte / Casse", color: "bg-red-100 text-red-800" },
};

export default async function InventoryMovementsPage({ searchParams }: Props) {
  const { tenant, locale } = await requireAdmin([
    "owner",
    "admin",
    "staff",
    "cashier",
    "accountant",
  ]);
  const params = await searchParams;
  const admin = createAdminClient();

  // 1. Fetch locations for filter
  const { data: locations } = await admin
    .from("locations")
    .select("id, name")
    .eq("tenant_id", tenant.id);

  // 2. Build movements query
  let q = admin
    .from("stock_movements")
    .select(`
      id,
      qty_delta,
      kind,
      unit_cost_ht_millimes,
      reference_type,
      reference_id,
      reason,
      created_at,
      location_id,
      variant_id,
      locations ( name ),
      product_variants (
        sku,
        options,
        products ( name )
      )
    `)
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(150);

  if (params.kind) q = q.eq("kind", params.kind);
  if (params.locationId) q = q.eq("location_id", params.locationId);

  const { data: movementsData } = await q;

  const movements = (movementsData ?? []).map((m) => {
    const pv = m.product_variants as unknown as {
      sku: string | null;
      options: { label?: string; color?: string } | null;
      products: { name: unknown } | null;
    } | null;

    const pName = pv?.products?.name;
    const productName =
      typeof pName === "object" && pName !== null
        ? (pName as Record<string, string>)[tenant.default_locale] ||
          Object.values(pName as Record<string, string>)[0] ||
          "Produit"
        : String(pName ?? "Produit");

    const variantLabel = pv?.options?.label || pv?.options?.color || "";
    const loc = m.locations as unknown as { name: string } | null;

    return {
      id: m.id,
      qtyDelta: m.qty_delta,
      kind: m.kind,
      unitCostHtMillimes: Number(m.unit_cost_ht_millimes) || 0,
      referenceType: m.reference_type,
      referenceId: m.reference_id,
      reason: m.reason,
      createdAt: m.created_at,
      productName,
      variantLabel,
      sku: pv?.sku ?? null,
      locationName: loc?.name ?? "Inconnu",
    };
  });

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition">
              ← Retour à l&apos;inventaire
            </Link>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900">
            Journal des Mouvements de Stock
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Registre inaltérable (append-only ledger) de toutes les entrées et sorties.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>🏬</span>
            <span>Vue synthétique</span>
          </Link>
        </div>
      </div>

      {/* Filter Ribbon */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs text-xs">
        <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mr-2">
          Filtrer par type :
        </span>
        <Link
          href="/admin/inventory/movements"
          className={`px-3 py-1.5 rounded-xl font-medium transition ${
            !params.kind ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          Tous
        </Link>
        {Object.entries(KIND_LABELS).map(([k, meta]) => {
          const active = params.kind === k;
          return (
            <Link
              key={k}
              href={`/admin/inventory/movements?kind=${k}${params.locationId ? `&locationId=${params.locationId}` : ""}`}
              className={`px-3 py-1.5 rounded-xl font-medium transition ${
                active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {meta.label}
            </Link>
          );
        })}
      </div>

      {/* Movements Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200/80">
            <tr>
              <th className="px-4 py-3.5">Date & Heure</th>
              <th className="px-4 py-3.5">Article</th>
              <th className="px-4 py-3.5">Emplacement</th>
              <th className="px-4 py-3.5">Type de Mouvement</th>
              <th className="px-4 py-3.5 text-right">Variation (Delta)</th>
              <th className="px-4 py-3.5 text-right">Coût Unitaire HT</th>
              <th className="px-4 py-3.5">Raison / Référence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {movements.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                  Aucun mouvement enregistré pour cette sélection.
                </td>
              </tr>
            ) : (
              movements.map((m) => {
                const kindMeta = KIND_LABELS[m.kind] || {
                  label: m.kind,
                  color: "bg-slate-100 text-slate-700",
                };
                const isPositive = m.qtyDelta > 0;
                const formattedDate = new Date(m.createdAt).toLocaleString(locale, {
                  dateStyle: "short",
                  timeStyle: "short",
                });

                return (
                  <tr key={m.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formattedDate}
                    </td>

                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="font-semibold">{m.productName}</div>
                      {m.variantLabel && (
                        <div className="text-[11px] text-slate-400">{m.variantLabel}</div>
                      )}
                      {m.sku && (
                        <div className="text-[10px] font-mono text-slate-400">{m.sku}</div>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {m.locationName}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${kindMeta.color}`}
                      >
                        {kindMeta.label}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <span
                        className={`font-mono font-bold text-sm ${
                          isPositive ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {isPositive ? `+${m.qtyDelta}` : m.qtyDelta}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right text-slate-600">
                      {m.unitCostHtMillimes > 0
                        ? formatMillimes(m.unitCostHtMillimes, locale)
                        : "—"}
                    </td>

                    <td className="px-4 py-3 text-slate-500 max-w-xs">
                      {m.reason && <div className="text-slate-800 font-medium">{m.reason}</div>}
                      {m.referenceType && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          Ref: {m.referenceType}
                          {m.referenceId ? ` (${m.referenceId.slice(0, 8)}...)` : ""}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

