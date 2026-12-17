"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { slugify } from "@/lib/content";
import { getLocaleMeta } from "@/lib/locales";
import { SingleImageUpload } from "@/components/admin/SingleImageUpload";
import { saveCategoryAction } from "./actions";

export type CategoryInitial = {
  id?: string;
  slug: string;
  parentId: string | null;
  position: number;
  isActive: boolean;
  name: Record<string, string>;
  imageUrl?: string | null;
};

const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";

export function CategoryForm({
  locales,
  defaultLocale,
  parents,
  initial,
  tenantId = "190d545e-3050-4d43-aa65-c6c7b9546919",
}: {
  locales: string[];
  defaultLocale: string;
  parents: { id: string; label: string }[];
  initial?: CategoryInitial;
  tenantId?: string;
}) {
  const t = useTranslations("admin.categories");
  const tc = useTranslations("admin.common");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState<Record<string, string>>(initial?.name ?? {});
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [parentId, setParentId] = useState(initial?.parentId ?? "");
  const [position, setPosition] = useState(initial?.position ?? 0);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveCategoryAction({
        id: initial?.id,
        slug,
        parentId: parentId || null,
        position,
        isActive,
        name,
        imageUrl,
      });
      if (!res.ok) return setError(t(`errors.${"error" in res ? res.error : "failed"}`));
      router.push("/admin/categories");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-5">
      <h1 className="font-heading text-3xl font-bold">{initial ? t("edit") : t("new")}</h1>
      {locales.map((l) => {
        const meta = getLocaleMeta(l);
        return (
          <label key={l} className="flex flex-col gap-1 text-sm font-medium">
            <span className="flex items-center gap-1.5">
              <span>{meta.flag}</span>
              <span>{t("name")} ({meta.nativeName})</span>
              {l === defaultLocale && <span className="text-primary text-xs">*</span>}
            </span>
            <input className={field} value={name[l] ?? ""} maxLength={120} dir={meta.dir}
              required={l === defaultLocale}
              onChange={(e) => {
                setName((n) => ({ ...n, [l]: e.target.value }));
                if (!slugTouched && l === defaultLocale) setSlug(slugify(e.target.value));
              }} />
          </label>
        );
      })}

      {/* Category Image Upload */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
        <SingleImageUpload
          tenantId={tenantId}
          value={imageUrl}
          onChange={(url) => setImageUrl(url)}
          label="Photo de la catégorie (affichée sur la page d'accueil)"
          folder="categories"
          aspect="video"
          placeholderText="Téléverser une photo pour cette catégorie"
        />
      </div>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("slug")}
        <input className={field} dir="ltr" value={slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*"
          onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("parent")}
        <select className={field} value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">{t("noParent")}</option>
          {parents.filter((p) => p.id !== initial?.id).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("position")}
        <input className={field} type="number" min={0} max={9999} value={position} dir="ltr"
          onChange={(e) => setPosition(Number(e.target.value))} />
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded" />
        {t("active")}
      </label>
      {error && <p role="alert" className="text-sm text-rose-600 font-medium">{error}</p>}
      <div className="flex gap-3 pt-2">
        <button disabled={pending} className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-slate-800 disabled:opacity-60 transition">
          {pending ? tc("saving") : tc("save")}
        </button>
        <button type="button" onClick={() => router.push("/admin/categories")} className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition">
          {tc("back")}
        </button>
      </div>
    </form>
  );
}
