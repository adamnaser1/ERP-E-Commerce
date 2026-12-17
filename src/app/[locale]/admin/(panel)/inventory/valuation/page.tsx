import "server-only";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMillimes } from "@/lib/money";

export default async function AdminInventoryValuationPage() {
  const { tenant, locale } = await requireAdmin([
    "owner",
    "admin",
    "accountant",
  ]);

  const admin = createAdminClient();

  // Fetch all products, categories, variants, and stock
  const { data: productsData } = await admin
    .from("products")
    .select(`
      id,
      name,
      categories ( id, name ),
      product_variants (
        id,
        sku,
        barcode,
        options,
        price_millimes,
        avg_cost_millimes,
        stock
      )
    `)
    .eq("tenant_id", tenant.id);

  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let totalUnits = 0;

  interface ValuationRow {
    productId: string;
    productName: string;
    categoryName: string;
    variantLabel: string;
    sku: string | null;
    barcode: string | null;
    stock: number;
    avgCostMillimes: number;
    priceMillimes: number;
    costValuationMillimes: number;
    retailValuationMillimes: number;
    marginMillimes: number;
    marginPercent: number;
  }

  const rows: ValuationRow[] = [];
  const categoryTotals: Record<string, { name: string; units: number; costVal: number; retailVal: number }> = {};

  for (const p of productsData ?? []) {
    const pName = p.name;
    const productName =
      typeof pName === "object" && pName !== null
        ? (pName as Record<string, string>)[tenant.default_locale] ||
          Object.values(pName as Record<string, string>)[0] ||
          "Produit"
        : String(pName ?? "Produit");

    const cat = p.categories as unknown as { id: string; name: unknown } | null;
    const catName =
      typeof cat?.name === "object" && cat?.name !== null
        ? (cat.name as Record<string, string>)[tenant.default_locale] ||
          Object.values(cat.name as Record<string, string>)[0] ||
          "Sans catégorie"
        : String(cat?.name ?? "Sans catégorie");

    for (const v of p.product_variants ?? []) {
      const stock = v.stock ?? 0;
      const price = Number(v.price_millimes) || 0;
      const cost = Number(v.avg_cost_millimes) || 0;

      const costVal = stock * cost;
      const retailVal = stock * price;
      const margin = price - cost;
      const marginPct = price > 0 ? Math.round((margin / price) * 100) : 0;

      totalUnits += stock;
      totalCostValuation += costVal;
      totalRetailValuation += retailVal;

      const opts = v.options as { label?: string; color?: string } | null;
      const variantLabel = opts?.label || opts?.color || "";

      rows.push({
        productId: p.id,
        productName,
        categoryName: catName,
        variantLabel,
        sku: v.sku,
        barcode: v.barcode,
        stock,
        avgCostMillimes: cost,
        priceMillimes: price,
        costValuationMillimes: costVal,
        retailValuationMillimes: retailVal,
        marginMillimes: margin,
        marginPercent: marginPct,
      });

      if (!categoryTotals[catName]) {
        categoryTotals[catName] = { name: catName, units: 0, costVal: 0, retailVal: 0 };
      }
      categoryTotals[catName].units += stock;
      categoryTotals[catName].costVal += costVal;
      categoryTotals[catName].retailVal += retailVal;
    }
  }

  const potentialGrossMargin = totalRetailValuation - totalCostValuation;
  const overallMarginPercent =
    totalRetailValuation > 0
      ? Math.round((potentialGrossMargin / totalRetailValuation) * 100)
      : 0;

  const lowMarginRows = rows.filter((r) => r.stock > 0 && r.marginPercent < 15);

  return (
    <div className="flex flex-col gap-6 animate-fade-in max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition">
              ← Retour à l&apos;inventaire
            </Link>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900">
            Rapport des Marges & Valorisation des Stocks
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Valorisation au Coût Moyen Unitaire Pondéré (PMP) vs Valeur marchande et marges commerciales.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>🏬</span>
            <span>Gestion de stock</span>
          </Link>
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Valorisation au Coût (PMP)
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-indigo-600">
            {formatMillimes(totalCostValuation, locale)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Coût d&apos;achat immobilisé en stock ({totalUnits} unités)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Valorisation Vente (TTC)
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-slate-900">
            {formatMillimes(totalRetailValuation, locale)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Chiffre d&apos;affaires potentiel
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Marge Brute Potentielle
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-emerald-600">
            {formatMillimes(potentialGrossMargin, locale)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Bénéfice brut théorique
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Taux de Marge Global
          </div>
          <div className="mt-2 text-3xl font-heading font-extrabold text-slate-900">
            {overallMarginPercent}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Moyenne pondérée du catalogue
          </div>
        </div>
      </div>

      {/* Low-Margin Alerts Ribbon */}
      {lowMarginRows.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
            <span>⚠️</span>
            <span>
              Alerte : {lowMarginRows.length} article(s) présentent une marge inférieure à 15%
            </span>
          </div>
          <div className="mt-2 text-xs text-amber-700">
            Vérifiez vos prix de vente ou négociez les prix d&apos;achat avec vos fournisseurs.
          </div>
        </div>
      )}

      {/* Breakdown by Category */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Répartition par Catégorie
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
              <tr>
                <th className="px-3 py-2">Catégorie</th>
                <th className="px-3 py-2 text-right">Unités</th>
                <th className="px-3 py-2 text-right">Valeur au Coût</th>
                <th className="px-3 py-2 text-right">Valeur Vente</th>
                <th className="px-3 py-2 text-right">Marge Brute</th>
                <th className="px-3 py-2 text-right">Taux de Marge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.values(categoryTotals).map((cat) => {
                const catMargin = cat.retailVal - cat.costVal;
                const catPct =
                  cat.retailVal > 0 ? Math.round((catMargin / cat.retailVal) * 100) : 0;
                return (
                  <tr key={cat.name} className="hover:bg-slate-50/60">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{cat.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{cat.units}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                      {formatMillimes(cat.costVal, locale)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-900">
                      {formatMillimes(cat.retailVal, locale)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-emerald-600">
                      +{formatMillimes(catMargin, locale)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                      {catPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Table */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Détail par Produit & Variante
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
              <tr>
                <th className="px-3 py-2">Article</th>
                <th className="px-3 py-2">Catégorie</th>
                <th className="px-3 py-2 text-right">Stock</th>
                <th className="px-3 py-2 text-right">Coût PMP</th>
                <th className="px-3 py-2 text-right">Prix Vente</th>
                <th className="px-3 py-2 text-right">Marge Unitaire</th>
                <th className="px-3 py-2 text-right">Taux</th>
                <th className="px-3 py-2 text-right">Valeur Stock Coût</th>
                <th className="px-3 py-2 text-right">Valeur Stock Vente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={`${r.productId}-${i}`} className="hover:bg-slate-50/60">
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    <div>{r.productName}</div>
                    {r.variantLabel && (
                      <div className="text-[10px] text-slate-400">{r.variantLabel}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{r.categoryName}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold">{r.stock}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                    {formatMillimes(r.avgCostMillimes, locale)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-900">
                    {formatMillimes(r.priceMillimes, locale)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-600">
                    +{formatMillimes(r.marginMillimes, locale)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold">
                    <span className={r.marginPercent < 15 ? "text-amber-600" : "text-emerald-600"}>
                      {r.marginPercent}%
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-medium text-indigo-600">
                    {formatMillimes(r.costValuationMillimes, locale)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-medium text-slate-900">
                    {formatMillimes(r.retailValuationMillimes, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

