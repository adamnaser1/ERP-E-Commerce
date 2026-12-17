import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { pickLocalized } from "@/lib/content";
import { deleteStockAlertAction, markStockAlertNotifiedAction } from "./actions";

export default async function StockAlertsAdminPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);

  const { data } = await supabase
    .from("stock_alerts")
    .select("id, channel, contact, status, created_at, notified_at, products(id, slug, name)")
    .eq("tenant_id", tenant.id)
    .order("status", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(100);

  const rows = (data ?? []) as unknown as Array<{
    id: string;
    channel: "email" | "whatsapp";
    contact: string;
    status: "pending" | "notified";
    created_at: string;
    notified_at: string | null;
    products: { id: string; slug: string; name: unknown } | { id: string; slug: string; name: unknown }[] | null;
  }>;

  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const dt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/admin/products" className="text-xs font-semibold text-slate-500 hover:text-slate-900">
            ← Produits
          </Link>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1 flex items-center gap-2.5">
            <span>🔔</span>
            <span>Alertes Retour en Stock</span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              {pendingCount} en attente
            </span>
          </h1>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Aucune alerte de retour en stock pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((r) => {
              const prod = Array.isArray(r.products) ? r.products[0] : r.products;
              const pName = prod ? pickLocalized(prod.name, locale, tenant.default_locale) : "Produit supprimé";
              const waPhone = r.contact.replace(/[^0-9]/g, "");
              const waLink = `https://wa.me/${waPhone.startsWith("216") ? waPhone : `216${waPhone}`}?text=${encodeURIComponent(
                `Bonjour ! Bonne nouvelle : "${pName}" est de nouveau en stock sur ${tenant.name} !`
              )}`;

              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === "pending"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {r.status === "pending" ? "En attente" : "Notifié"}
                      </span>
                      <span className="text-sm font-bold text-slate-900 truncate">{pName}</span>
                    </div>
                    <p className="text-xs text-slate-600" dir="ltr">
                      <span className="font-semibold uppercase text-[10px] text-slate-400 me-1.5">
                        {r.channel}:
                      </span>
                      {r.contact}
                      <span className="text-slate-400 ms-2">· {dt.format(new Date(r.created_at))}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {r.channel === "whatsapp" ? (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                      >
                        WhatsApp ↗
                      </a>
                    ) : (
                      <a
                        href={`mailto:${r.contact}?subject=${encodeURIComponent(`De nouveau en stock : ${pName}`)}`}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                      >
                        E-mail ↗
                      </a>
                    )}

                    {r.status === "pending" && (
                      <form action={markStockAlertNotifiedAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-black transition">
                          ✓ Marquer notifié
                        </button>
                      </form>
                    )}

                    <form action={deleteStockAlertAction}>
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
