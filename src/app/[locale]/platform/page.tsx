import "server-only";
import { requirePlatformAdmin } from "@/lib/platform/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Link } from "@/i18n/navigation";

type TenantRow = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  created_at: string;
  _orders: number;
  _products: number;
  _revenue: number; // millimes
};

export default async function PlatformDashboard() {
  await requirePlatformAdmin();
  const admin = createAdminClient();

  const { data: tenants } = await admin
    .from("tenants")
    .select("id, slug, name, is_active, created_at")
    .order("created_at", { ascending: false });

  // Fetch stats for all tenants in parallel
  const rows: TenantRow[] = await Promise.all(
    (tenants ?? []).map(async (t) => {
      const [{ count: ordersCount }, { count: productsCount }, { data: revenue }] =
        await Promise.all([
          admin
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", t.id),
          admin
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", t.id),
          admin
            .from("orders")
            .select("total_ttc_millimes")
            .eq("tenant_id", t.id)
            .eq("status", "paid"),
        ]);

      const totalRevenue = (revenue ?? []).reduce(
        (sum, o) => sum + (o.total_ttc_millimes ?? 0),
        0
      );

      return {
        ...t,
        _orders: ordersCount ?? 0,
        _products: productsCount ?? 0,
        _revenue: totalRevenue,
      };
    })
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-white tracking-wide">
            Boutiques
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            {rows.length} boutique{rows.length !== 1 ? "s" : ""} sur la plateforme
          </p>
        </div>
        <Link
          href="/platform/new"
          className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold uppercase tracking-widest text-black hover:bg-amber-300 transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Nouvelle boutique
        </Link>
      </div>

      {/* Table */}
      {rows.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-12 text-center">
          <p className="text-neutral-500 text-sm">Aucune boutique. Créez-en une !</p>
          <Link
            href="/platform/new"
            className="mt-4 inline-block text-xs font-bold uppercase tracking-widest text-amber-400 hover:underline"
          >
            Créer la première boutique →
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead className="bg-neutral-900 border-b border-neutral-800">
              <tr>
                {["Boutique", "Slug", "Statut", "Produits", "Commandes", "CA (TND)", "Actions"].map(
                  (h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-widest text-neutral-500"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 bg-neutral-950">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-neutral-900/60 transition-colors">
                  <td className="px-4 py-3 font-medium text-white">{t.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{t.slug}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        t.is_active
                          ? "bg-emerald-900/50 text-emerald-300"
                          : "bg-red-900/50 text-red-300"
                      }`}
                    >
                      <span className={`size-1.5 rounded-full ${t.is_active ? "bg-emerald-400" : "bg-red-400"}`} />
                      {t.is_active ? "Active" : "Suspendue"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{t._products}</td>
                  <td className="px-4 py-3 text-neutral-300">{t._orders}</td>
                  <td className="px-4 py-3 text-neutral-300">
                    {(t._revenue / 1000).toFixed(3)}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/platform/shops/${t.id}`}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors"
                    >
                      Gérer →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

