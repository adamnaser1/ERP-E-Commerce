import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { pickLocalized } from "@/lib/content";
import { deleteCategoryAction } from "./actions";

type Row = {
  id: string;
  slug: string;
  name: unknown;
  parent_id: string | null;
  position: number;
  is_active: boolean;
  image_url: string | null;
};

export default async function CategoriesPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const t = await getTranslations("admin.categories");
  const tc = await getTranslations("admin.common");

  const { data } = await supabase
    .from("categories")
    .select("id, slug, name, parent_id, position, is_active, image_url")
    .eq("tenant_id", tenant.id)
    .order("position")
    .limit(500);
  const rows = (data ?? []) as Row[];
  const roots = rows.filter((r) => !r.parent_id);
  const ordered = roots.flatMap((r) => [
    { ...r, depth: 0 },
    ...rows.filter((c) => c.parent_id === r.id).map((c) => ({ ...c, depth: 1 })),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl font-bold text-slate-900">{t("title")}</h1>
          <p className="text-xs text-slate-500 mt-1">Gérez vos catégories de produits et leurs visuels d'accueil.</p>
        </div>
        <Link
          href="/admin/categories/new"
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
        >
          + {t("new")}
        </Link>
      </div>
      {ordered.length === 0 && <p className="text-foreground/60">{t("empty")}</p>}
      <ul className="flex flex-col gap-2.5">
        {ordered.map((c) => (
          <li
            key={c.id}
            className={`flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs transition hover:border-slate-300 ${
              c.depth ? "ms-8" : ""
            }`}
          >
            {c.image_url ? (
              <img
                src={c.image_url}
                alt=""
                className="size-11 rounded-xl object-cover shrink-0 border border-slate-200 shadow-2xs"
              />
            ) : (
              <div className="size-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0 text-base border border-slate-200/60">
                🏷️
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-slate-900">
                {pickLocalized(c.name, locale, tenant.default_locale)}
              </p>
              <p className="text-xs text-slate-400" dir="ltr">
                /{c.slug}
              </p>
            </div>
            {!c.is_active && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500 font-medium">
                {tc("inactive")}
              </span>
            )}
            <Link
              href={`/admin/categories/${c.id}`}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {tc("edit")}
            </Link>
            <form action={deleteCategoryAction}>
              <input type="hidden" name="id" value={c.id} />
              <button className="rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 transition">
                {tc("delete")}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
