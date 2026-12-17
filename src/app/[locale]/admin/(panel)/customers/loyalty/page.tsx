import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { saveLoyaltySettingsAction } from "./actions";

export default async function LoyaltyAdminPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);

  const [{ data: settings }, { data: txs }] = await Promise.all([
    supabase
      .from("loyalty_settings")
      .select("*")
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    supabase
      .from("loyalty_transactions")
      .select("id, points, reason, note, created_at, customers(full_name, phone)")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const s = {
    enabled: settings?.enabled ?? true,
    points_per_dinar: settings?.points_per_dinar ?? 1,
    millimes_per_point: Number(settings?.millimes_per_point ?? 50),
    min_redeem_points: settings?.min_redeem_points ?? 20,
    max_discount_percent: settings?.max_discount_percent ?? 50,
  };

  const dt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="border-b border-slate-200 pb-5">
        <Link href="/admin/customers" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
          ← Clients
        </Link>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1 flex items-center gap-2.5">
          <span>🎁</span>
          <span>Programme de Fidélité</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Récompensez vos clients à chaque commande et laissez-les convertir leurs points au paiement.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          action={saveLoyaltySettingsAction}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4 h-fit"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-sm font-bold text-slate-900">Paramètres des points</span>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={s.enabled}
                className="size-4 accent-black rounded"
              />
              <span>Activé</span>
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700">Points gagnés par 1 TND dépensé</span>
            <input
              type="number"
              name="pointsPerDinar"
              defaultValue={s.points_per_dinar}
              min={0}
              max={100}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700">Valeur d&apos;un point (en millimes)</span>
            <input
              type="number"
              name="millimesPerPoint"
              defaultValue={s.millimes_per_point}
              min={1}
              max={10000}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            />
            <span className="text-[11px] text-slate-400 block">Ex : 50 millimes = 0,050 TND par point (5% de remise si 1 pt/TND)</span>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700">Seuil minimum d&apos;utilisation (points)</span>
            <input
              type="number"
              name="minRedeemPoints"
              defaultValue={s.min_redeem_points}
              min={1}
              max={10000}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700">Remise max par commande (%)</span>
            <input
              type="number"
              name="maxDiscountPercent"
              defaultValue={s.max_discount_percent}
              min={5}
              max={100}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            />
          </label>

          <button className="w-full rounded-xl bg-slate-950 py-2.5 text-xs font-bold text-white hover:bg-black transition">
            Enregistrer les règles
          </button>
        </form>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            Derniers mouvements de points
          </h2>
          {!txs || txs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Aucune transaction de points enregistrée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(txs as unknown as Array<{
                id: string;
                points: number;
                reason: string;
                note: string | null;
                created_at: string;
                customers: { full_name: string; phone: string } | null;
              }>).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">
                      {tx.customers?.full_name ?? "Client"}{" "}
                      <span className="font-normal text-slate-400">({tx.note || tx.reason})</span>
                    </p>
                    <p className="text-[11px] text-slate-400">{dt.format(new Date(tx.created_at))}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold ${
                      tx.points >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
