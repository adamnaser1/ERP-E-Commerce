import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { formatMillimes } from "@/lib/money";
import { deleteAbandonedCartAction, markAbandonedRemindedAction } from "./actions";

export default async function AbandonedCartsPage({
  searchParams,
}: {
  searchParams: Promise<{ promo?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  const [{ data: carts }, { data: promos }] = await Promise.all([
    supabase
      .from("abandoned_carts")
      .select("id, customer_name, customer_phone, customer_email, items, subtotal_millimes, status, reminded_at, updated_at")
      .eq("tenant_id", tenant.id)
      .neq("status", "recovered")
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("promotions")
      .select("id, code, type, value")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .limit(20),
  ]);

  const rows = (carts ?? []) as Array<{
    id: string;
    customer_name: string | null;
    customer_phone: string | null;
    customer_email: string | null;
    items: Array<{ name: string; qty: number; lineTotal?: number }>;
    subtotal_millimes: number;
    status: "abandoned" | "reminded";
    reminded_at: string | null;
    updated_at: string;
  }>;

  const activePromos = (promos ?? []) as Array<{ id: string; code: string; type: string; value: number }>;
  const selectedPromo = activePromos.find((p) => p.code === sp.promo)?.code ?? activePromos[0]?.code ?? "";
  const dt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/admin/orders" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
            ← Commandes
          </Link>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1 flex items-center gap-2.5">
            <span>🛒</span>
            <span>Paniers Abandonnés</span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              {rows.length}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Relancez les clients qui ont commencé leur commande sans la finaliser.
          </p>
        </div>

        {activePromos.length > 0 && (
          <form className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">Code promo inclus :</span>
            <select
              name="promo"
              defaultValue={selectedPromo}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-900"
            >
              <option value="">Aucun</option>
              {activePromos.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.code} ({p.type === "percent" ? `-${p.value}%` : `-${money(p.value)}`})
                </option>
              ))}
            </select>
            <button className="rounded-xl bg-slate-900 px-3 py-2 font-bold text-white hover:bg-black transition">
              Appliquer
            </button>
          </form>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Aucun panier abandonné en attente pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((r) => {
              const firstName = (r.customer_name || "Bonjour").split(" ")[0];
              const itemSummary = (r.items ?? []).map((i) => `${i.name} (×${i.qty})`).join(", ");
              const promoText = selectedPromo
                ? ` Utilisez le code ${selectedPromo} pour profiter d'une remise !`
                : "";
              const msg = `Bonjour ${firstName} ! Vous avez laissé des articles dans votre panier sur ${tenant.name} (${itemSummary} · ${money(r.subtotal_millimes)}).${promoText}`;

              const waDigits = (r.customer_phone ?? "").replace(/[^0-9]/g, "");
              const waUrl = waDigits
                ? `https://wa.me/${waDigits.startsWith("216") ? waDigits : `216${waDigits}`}?text=${encodeURIComponent(msg)}`
                : null;
              const mailUrl = r.customer_email
                ? `mailto:${r.customer_email}?subject=${encodeURIComponent(`Votre panier vous attend sur ${tenant.name}`)}&body=${encodeURIComponent(msg)}`
                : null;

              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === "abandoned"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-sky-100 text-sky-800"
                        }`}
                      >
                        {r.status === "abandoned" ? "À relancer" : "Relancé"}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {r.customer_name || "Client"}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-slate-950">
                        {money(r.subtotal_millimes)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate">{itemSummary || "—"}</p>
                    <p className="text-[11px] text-slate-400" dir="ltr">
                      {[r.customer_phone, r.customer_email].filter(Boolean).join(" · ")} ·{" "}
                      {dt.format(new Date(r.updated_at))}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                      >
                        WhatsApp ↗
                      </a>
                    )}
                    {mailUrl && (
                      <a
                        href={mailUrl}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                      >
                        E-mail ↗
                      </a>
                    )}
                    {r.status === "abandoned" && (
                      <form action={markAbandonedRemindedAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-black transition">
                          ✓ Marquer relancé
                        </button>
                      </form>
                    )}
                    <form action={deleteAbandonedCartAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition">
                        Supprimer
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
