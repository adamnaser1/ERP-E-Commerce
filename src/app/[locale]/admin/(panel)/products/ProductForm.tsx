"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { slugify } from "@/lib/content";
import { TVA_RATES } from "@/lib/validation/product";
import { getLocaleMeta } from "@/lib/locales";
import { deleteProductAction, saveProductAction } from "./actions";
import { ImageUploader } from "./ImageUploader";
import { matchNamedColor } from "@/lib/colorExtractor";
import {
  UNIT_OPTIONS,
  getMergedSuggestedSpecs,
  getMergedVariantPresets,
  type ShopTypeId,
} from "@/lib/shop-types";

export type VariantForm = {
  id?: string;
  label: string;
  sku: string;
  price: string;
  compareAt: string;
  stock: number;
  color?: string;
  imageIndex?: number | null;
};
export type ProductSpec = { key: string; value: string };
export type InitialProduct = {
  id?: string; categoryId?: string | null; slug: string; status: "draft" | "active" | "archived"; tvaRate: number;
  name: Record<string, string>; description: Record<string, string>;
  specs?: ProductSpec[]; unitLabel?: string; weightGrams?: number | null;
  expiresAt?: string; seoTitle?: Record<string, string>; seoDescription?: Record<string, string>; ogImage?: string;
  images: string[]; variants: VariantForm[];
};

const field = "w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none transition";
const emptyVariant: VariantForm = { label: "", sku: "", price: "", compareAt: "", stock: 0, color: "", imageIndex: null };

export function ProductForm({ tenantId, locales, defaultLocale, initial, categories, shopTypes = ["fashion"] }: {
  tenantId: string; locales: string[]; defaultLocale: string; initial?: InitialProduct;
  categories: { id: string; label: string }[];
  shopTypes?: ShopTypeId[];
}) {
  const t = useTranslations("admin.form");
  const tStatus = useTranslations("admin.products.status");
  const uiLocale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();

  const [tab, setTab] = useState(locales.includes(uiLocale) ? uiLocale : defaultLocale);
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [categoryId, setCategoryId] = useState<string>(initial?.categoryId ?? "");
  const [status, setStatus] = useState(initial?.status ?? "draft");
  const [tvaRate, setTvaRate] = useState(initial?.tvaRate ?? 19);
  const [name, setName] = useState<Record<string, string>>(initial?.name ?? {});
  const [description, setDescription] = useState<Record<string, string>>(initial?.description ?? {});
  const [specs, setSpecs] = useState<ProductSpec[]>(initial?.specs ?? []);
  const [unitLabel, setUnitLabel] = useState<string>(initial?.unitLabel ?? "");
  const [weightGrams, setWeightGrams] = useState<string>(initial?.weightGrams != null ? String(initial.weightGrams) : "");
  const [expiresAt, setExpiresAt] = useState<string>(initial?.expiresAt ?? "");
  const [seoTitle, setSeoTitle] = useState<Record<string, string>>(initial?.seoTitle ?? {});
  const [seoDescription, setSeoDescription] = useState<Record<string, string>>(initial?.seoDescription ?? {});
  const [ogImage, setOgImage] = useState<string>(initial?.ogImage ?? "");
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [variants, setVariants] = useState<VariantForm[]>(initial?.variants?.length ? initial.variants : [{ ...emptyVariant }]);
  const [error, setError] = useState<string | null>(null);

  const suggestedSpecKeys = getMergedSuggestedSpecs(shopTypes, uiLocale);
  const dynamicVariantPresets = getMergedVariantPresets(shopTypes);
  const [activePresetId, setActivePresetId] = useState<string>(dynamicVariantPresets[0]?.id ?? "clothing_sizes");
  const [presetOptionsState, setPresetOptionsState] = useState<Record<string, Record<string, { enabled: boolean; qty: number }>>>(() => {
    const map: Record<string, Record<string, { enabled: boolean; qty: number }>> = {};
    for (const grp of dynamicVariantPresets) {
      map[grp.id] = Object.fromEntries(grp.options.map((opt, idx) => [opt, { enabled: idx < 4, qty: 10 }]));
    }
    return map;
  });

  function addSpecRow(presetKey = "") {
    if (presetKey && specs.some((s) => s.key.toLowerCase() === presetKey.toLowerCase())) return;
    setSpecs((prev) => [...prev, { key: presetKey, value: "" }]);
  }

  // Clothing & Shoe Size / Color Matrix Generator
  const [showGenerator, setShowGenerator] = useState(false);
  const [generatorMode, setGeneratorMode] = useState<"clothing" | "shoes">("clothing");
  const [clothingSizes, setClothingSizes] = useState<Record<string, { enabled: boolean; qty: number }>>({
    XXS: { enabled: false, qty: 3 },
    XS: { enabled: true, qty: 5 },
    S: { enabled: true, qty: 8 },
    M: { enabled: true, qty: 12 },
    L: { enabled: true, qty: 12 },
    XL: { enabled: true, qty: 8 },
    XXL: { enabled: true, qty: 4 },
    "3XL": { enabled: false, qty: 2 },
  });
  const [shoeSizes, setShoeSizes] = useState<Record<string, { enabled: boolean; qty: number }>>({
    "36": { enabled: false, qty: 2 },
    "37": { enabled: true, qty: 4 },
    "38": { enabled: true, qty: 6 },
    "39": { enabled: true, qty: 8 },
    "40": { enabled: true, qty: 10 },
    "41": { enabled: true, qty: 10 },
    "42": { enabled: true, qty: 8 },
    "43": { enabled: true, qty: 6 },
    "44": { enabled: true, qty: 4 },
    "45": { enabled: false, qty: 2 },
    "46": { enabled: false, qty: 2 },
  });
  const [batchStockInput, setBatchStockInput] = useState<string>("10");
  const [chosenColors, setChosenColors] = useState<Array<{ name: string; hex: string }>>([
    { name: "Noir", hex: "#18181b" },
    { name: "Bleu Marine", hex: "#1e3a8a" },
  ]);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#3f6212");
  const [genBasePrice, setGenBasePrice] = useState("");
  const [genCompareAt, setGenCompareAt] = useState("");

  const presetColors = [
    { name: "Noir", hex: "#18181b" },
    { name: "Blanc", hex: "#f8fafc" },
    { name: "Bleu Marine", hex: "#1e3a8a" },
    { name: "Gris Chiné", hex: "#64748b" },
    { name: "Camel / Beige", hex: "#d6c7b2" },
    { name: "Vert Olive", hex: "#3f6212" },
    { name: "Bordeaux", hex: "#991b1b" },
    { name: "Rose Poudré", hex: "#f472b6" },
  ];

  function togglePresetColor(c: { name: string; hex: string }) {
    if (chosenColors.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) {
      setChosenColors((prev) => prev.filter((x) => x.name.toLowerCase() !== c.name.toLowerCase()));
    } else {
      setChosenColors((prev) => [...prev, c]);
    }
  }

  function addCustomColor() {
    if (!newColorName.trim()) return;
    setChosenColors((prev) => [...prev, { name: newColorName.trim(), hex: newColorHex }]);
    setNewColorName("");
  }

  function setAllSizes(enabled: boolean) {
    const isCloth = generatorMode === "clothing";
    const updater = isCloth ? setClothingSizes : setShoeSizes;
    updater((prev: any) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        next[k] = { ...next[k], enabled };
      }
      return next;
    });
  }

  function applyBatchStock() {
    const qty = parseInt(batchStockInput) || 0;
    const isCloth = generatorMode === "clothing";
    const updater = isCloth ? setClothingSizes : setShoeSizes;
    updater((prev: any) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (next[k].enabled) {
          next[k] = { ...next[k], qty };
        }
      }
      return next;
    });
  }

  function generateMatrix() {
    const activeSizes = Object.entries(
      generatorMode === "clothing" ? clothingSizes : shoeSizes
    ).filter(([, val]) => val.enabled);

    const price = genBasePrice || variants[0]?.price || "49.000";
    const compareAt = genCompareAt || variants[0]?.compareAt || "";
    const baseSku = (slug || "PROD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

    const newVariants: VariantForm[] = [];

    if (chosenColors.length > 0 && activeSizes.length > 0) {
      for (const color of chosenColors) {
        for (const [size, { qty }] of activeSizes) {
          newVariants.push({
            label: `${color.name} / ${size}`,
            sku: `${baseSku}-${color.name.slice(0, 3).toUpperCase()}-${size}`,
            price,
            compareAt,
            stock: qty,
            color: color.hex,
            imageIndex: null,
          });
        }
      }
    } else if (activeSizes.length > 0) {
      for (const [size, { qty }] of activeSizes) {
        newVariants.push({
          label: size,
          sku: `${baseSku}-${size}`,
          price,
          compareAt,
          stock: qty,
          color: "",
          imageIndex: null,
        });
      }
    } else if (chosenColors.length > 0) {
      for (const color of chosenColors) {
        newVariants.push({
          label: color.name,
          sku: `${baseSku}-${color.name.slice(0, 3).toUpperCase()}`,
          price,
          compareAt,
          stock: 10,
          color: color.hex,
          imageIndex: null,
        });
      }
    }

    if (newVariants.length > 0) {
      setVariants(newVariants);
      setShowGenerator(false);
    }
  }

  function setVariant(i: number, patch: Partial<VariantForm>) {
    setVariants((vs) => vs.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));
  }

  function onNameChange(value: string) {
    setName((n) => ({ ...n, [tab]: value }));
    // Auto-generate the slug from the default-language name until the admin edits it by hand.
    if (!slugTouched && tab === defaultLocale) setSlug(slugify(value));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveProductAction({
        id: initial?.id,
        categoryId: categoryId || null,
        slug,
        status,
        tvaRate,
        name,
        description,
        specs: specs.filter((s) => s.key.trim() && s.value.trim()),
        unitLabel: unitLabel.trim() || null,
        weightGrams: weightGrams.trim() ? Math.max(0, Math.round(Number(weightGrams) || 0)) : null,
        expiresAt: expiresAt.trim() || null,
        seoTitle,
        seoDescription,
        ogImage: ogImage.trim() || null,
        images,
        variants: variants.map((v) => ({ ...v, stock: Number(v.stock) || 0 })),
      });
      if (!res.ok) {
        const errType = "error" in res && res.error ? res.error : "save_failed";
        const msg = (t as any).has?.(`errors.${errType}`) ? t(`errors.${errType}` as any) : t("errors.save_failed");
        const detailStr = "details" in res && res.details ? ` : ${res.details}` : "";
        return setError(`${msg}${detailStr}`);
      }
      router.push("/admin/products");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl">{initial ? t("editTitle") : t("newTitle")}</h1>

      {/* Basic info with one tab per enabled language */}
      <section className="flex flex-col gap-4 rounded-theme border bg-background p-4">
        <h2 className="font-medium">{t("basic")}</h2>
        <div className="flex flex-wrap gap-2">
          {locales.map((l) => {
            const meta = getLocaleMeta(l);
            const isDefault = l === defaultLocale;
            const isSelected = tab === l;
            return (
              <button
                key={l}
                type="button"
                onClick={() => setTab(l)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                  isSelected
                    ? "border-primary bg-primary text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{meta.flag}</span>
                <span>{meta.nativeName}</span>
                {isDefault && <span className="text-[10px] opacity-75">(Défaut)</span>}
              </button>
            );
          })}
        </div>
        <label className="flex flex-col gap-1 text-sm">
          {t("name")}
          <input className={field} value={name[tab] ?? ""} onChange={(e) => onNameChange(e.target.value)}
            maxLength={200} dir={tab === "ar" ? "rtl" : "ltr"} required={tab === defaultLocale} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("description")}
          <textarea className={field} rows={5} value={description[tab] ?? ""} maxLength={5000}
            dir={tab === "ar" ? "rtl" : "ltr"}
            onChange={(e) => setDescription((d) => ({ ...d, [tab]: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("category")}
          <select className={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t("noCategory")}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">
            {t("slug")}
            <input className={field} dir="ltr" value={slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*"
              onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("status")}
            <select className={field} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              {(["draft", "active", "archived"] as const).map((s) => <option key={s} value={s}>{tStatus(s)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("tva")}
            <select className={field} value={tvaRate} onChange={(e) => setTvaRate(Number(e.target.value))}>
              {TVA_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </label>
        </div>

        {/* Unit Pricing & Weight */}
        <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
          <label className="flex flex-col gap-1 text-sm">
            <span>Unité de vente (prix affiché)</span>
            <select className={field} value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)}>
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {uiLocale === "ar" ? u.label.ar : uiLocale === "en" ? u.label.en : u.label.fr}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>Poids d&apos;expédition (grammes, optionnel)</span>
            <input
              type="number"
              min={0}
              className={field}
              value={weightGrams}
              onChange={(e) => setWeightGrams(e.target.value)}
              placeholder="ex: 250"
            />
          </label>
        </div>
      </section>

      {/* Flexible Product Specifications (Industry-agnostic) */}
      <section className="flex flex-col gap-3 rounded-theme border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-medium text-base">Caractéristiques & Fiche Technique</h2>
            <p className="text-xs text-foreground/60">
              Ajoutez les détails propres à votre secteur (matière, contenance, garantie, origine, dimensions...).
            </p>
          </div>
          <button
            type="button"
            onClick={() => addSpecRow("")}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            + Ajouter une ligne
          </button>
        </div>

        {suggestedSpecKeys.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 me-1">Suggestions :</span>
            {suggestedSpecKeys.map((key) => {
              const already = specs.some((s) => s.key.toLowerCase() === key.toLowerCase());
              return (
                <button
                  key={key}
                  type="button"
                  disabled={already}
                  onClick={() => addSpecRow(key)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    already
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200 opacity-70"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-primary hover:text-primary"
                  }`}
                >
                  {already ? `✓ ${key}` : `+ ${key}`}
                </button>
              );
            })}
          </div>
        )}

        {specs.length > 0 && (
          <div className="space-y-2 pt-1">
            {specs.map((spec, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={spec.key}
                  onChange={(e) => setSpecs((prev) => prev.map((s, i) => (i === idx ? { ...s, key: e.target.value } : s)))}
                  placeholder="Caractéristique (ex: Contenance, Garantie)"
                  className={field}
                />
                <input
                  type="text"
                  value={spec.value}
                  onChange={(e) => setSpecs((prev) => prev.map((s, i) => (i === idx ? { ...s, value: e.target.value } : s)))}
                  placeholder="Valeur (ex: 100 ml, 24 mois)"
                  className={field}
                />
                <button
                  type="button"
                  onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-xl border border-rose-200 px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
                  aria-label="Supprimer"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-theme border bg-background p-4">
        <h2 className="font-medium">{t("images")}</h2>
        <ImageUploader
          tenantId={tenantId}
          images={images}
          onChange={setImages}
          onColorDetected={(col, idx) => {
            // Instant variant creation or linking from photo color detection
            setVariants((prev) => {
              const basePrice = prev[0]?.price || "49.000";
              const baseCompareAt = prev[0]?.compareAt || "";
              const baseSlug = (slug || "PROD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
              if (prev.length === 1 && !prev[0].label && !prev[0].color) {
                return [{
                  ...prev[0],
                  label: col.name,
                  color: col.hex,
                  imageIndex: idx,
                  sku: prev[0].sku || `${baseSlug}-${col.name.slice(0, 3).toUpperCase()}`,
                }];
              }
              return [
                ...prev,
                {
                  ...emptyVariant,
                  price: basePrice,
                  compareAt: baseCompareAt,
                  stock: 5,
                  label: col.name,
                  color: col.hex,
                  imageIndex: idx,
                  sku: `${baseSlug}-${col.name.slice(0, 3).toUpperCase()}-${prev.length + 1}`,
                },
              ];
            });
          }}
        />
      </section>

      <section className="flex flex-col gap-4 rounded-theme border bg-background p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-medium text-base">{t("variants")}</h2>
            <p className="text-xs text-foreground/60 mt-0.5">
              Définissez les options (couleur, taille), les prix et associez directement la photo correspondante à chaque déclinaison.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowGenerator(!showGenerator)}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 transition"
          >
            <span>✨</span>
            <span>{showGenerator ? "Masquer le générateur" : "Assistant Déclinaisons"}</span>
          </button>
        </div>

        {/* CLOTHING & SHOE VARIANT GENERATOR ACCORDION */}
        {showGenerator && (
          <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 p-4 sm:p-5 space-y-5 animate-fade-in">
            <div className="flex items-center justify-between border-b border-primary/10 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Assistant Déclinaisons Multi-Secteurs
                </h3>
                <p className="text-xs text-slate-600">
                  Cochez les options, indiquez le stock, et générez automatiquement la grille complète.
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-white p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setGeneratorMode("clothing")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    generatorMode === "clothing"
                      ? "bg-primary text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  👕 Vêtements
                </button>
                <button
                  type="button"
                  onClick={() => setGeneratorMode("shoes")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    generatorMode === "shoes"
                      ? "bg-primary text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  👟 Chaussures
                </button>
              </div>
            </div>

            {/* Industry-Specific Quick Presets (Beauty, Electronics, Food, Home, etc.) */}
            {dynamicVariantPresets.some((g) => g.id !== "clothing_sizes" && g.id !== "shoe_sizes") && (
              <div className="rounded-xl border border-primary/15 bg-white/80 p-3 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Modèles rapides selon votre boutique :
                </span>
                <div className="flex flex-wrap gap-2">
                  {dynamicVariantPresets
                    .filter((g) => g.id !== "clothing_sizes" && g.id !== "shoe_sizes")
                    .map((group) => (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => {
                          const price = genBasePrice || variants[0]?.price || "49.000";
                          const compareAt = genCompareAt || variants[0]?.compareAt || "";
                          const baseSku = (slug || "PROD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
                          const stockVal = parseInt(batchStockInput) || 10;
                          setVariants(
                            group.options.map((opt) => ({
                              label: opt,
                              sku: `${baseSku}-${opt.replace(/[^A-Z0-9]/gi, "").slice(0, 6).toUpperCase()}`,
                              price,
                              compareAt,
                              stock: stockVal,
                              color: "",
                              imageIndex: null,
                            })),
                          );
                          setShowGenerator(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-primary hover:text-primary transition"
                      >
                        <span>⚡</span>
                        <span>{uiLocale === "ar" ? group.label.ar : uiLocale === "en" ? group.label.en : group.label.fr}</span>
                        <span className="text-[10px] font-normal text-slate-400">({group.options.length})</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Sizes Selection with Individual Stock Counters & Quick Actions */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  1. Tailles disponibles & Stock par taille :
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setAllSizes(true)}
                    className="text-primary hover:underline font-semibold"
                  >
                    Tout cocher
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setAllSizes(false)}
                    className="text-slate-500 hover:underline"
                  >
                    Tout décocher
                  </button>
                  <span className="text-slate-300">·</span>
                  <div className="flex items-center gap-1.5 ms-2">
                    <span className="text-slate-600">Stock par défaut :</span>
                    <input
                      type="number"
                      min={0}
                      value={batchStockInput}
                      onChange={(e) => setBatchStockInput(e.target.value)}
                      className="w-12 rounded border border-slate-200 px-1.5 py-0.5 text-center font-bold bg-white"
                    />
                    <button
                      type="button"
                      onClick={applyBatchStock}
                      className="rounded bg-slate-900 text-white px-2 py-0.5 text-[11px] font-bold hover:bg-black transition"
                    >
                      Appliquer à tous
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5">
                {Object.entries(generatorMode === "clothing" ? clothingSizes : shoeSizes).map(
                  ([size, data]) => {
                    const isCloth = generatorMode === "clothing";
                    const isChecked = data.enabled;

                    return (
                      <div
                        key={size}
                        className={`rounded-xl border p-2.5 transition flex flex-col justify-between gap-1.5 ${
                          isChecked
                            ? "border-primary bg-white shadow-2xs"
                            : "border-slate-200 bg-slate-50/60 opacity-60"
                        }`}
                      >
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const updater = isCloth ? setClothingSizes : setShoeSizes;
                              updater((prev: any) => ({
                                ...prev,
                                [size]: { ...prev[size], enabled: e.target.checked },
                              }));
                            }}
                            className="size-4 rounded text-primary"
                          />
                          <span className="font-bold text-sm text-slate-900">{size}</span>
                        </label>

                        {isChecked && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500">
                            <span>Stock :</span>
                            <input
                              type="number"
                              min={0}
                              value={data.qty}
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                const updater = isCloth ? setClothingSizes : setShoeSizes;
                                updater((prev: any) => ({
                                  ...prev,
                                  [size]: { ...prev[size], qty: val },
                                }));
                              }}
                              className="w-14 rounded border border-slate-200 px-1 py-0.5 text-center font-bold text-slate-900 bg-white"
                            />
                          </div>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Colors Selection */}
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-2">
                2. Couleurs disponibles :
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {presetColors.map((c) => {
                  const isPicked = chosenColors.some(
                    (x) => x.name.toLowerCase() === c.name.toLowerCase()
                  );
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => togglePresetColor(c)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        isPicked
                          ? "border-primary bg-white text-slate-950 ring-2 ring-primary/20 shadow-xs"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className="size-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                      {isPicked && <span className="text-primary font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>

              {/* Add custom color */}
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="size-8 rounded-lg border border-slate-300 p-0.5 bg-white cursor-pointer"
                />
                <input
                  type="text"
                  placeholder="Nom de couleur personnalisée (ex: Bordeaux, Olive...)"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs w-64"
                />
                <button
                  type="button"
                  onClick={addCustomColor}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  + Ajouter
                </button>
              </div>
            </div>

            {/* Common Price & Generate Button */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-primary/10 pt-4">
              <div className="flex items-center gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase">
                    Prix de vente unitaire (TND)
                  </label>
                  <input
                    type="text"
                    value={genBasePrice}
                    onChange={(e) => setGenBasePrice(e.target.value)}
                    placeholder="ex: 59.900"
                    className="mt-0.5 w-32 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase">
                    Ancien Prix (barré)
                  </label>
                  <input
                    type="text"
                    value={genCompareAt}
                    onChange={(e) => setGenCompareAt(e.target.value)}
                    placeholder="ex: 79.900"
                    className="mt-0.5 w-32 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={generateMatrix}
                className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-primary/90 transition active:scale-98"
              >
                ⚡ Générer la grille des déclinaisons
              </button>
            </div>
          </div>
        )}

        {variants.map((v, i) => (
          <div key={v.id ?? i} className="flex flex-col gap-3 rounded-theme border border-slate-200/80 bg-surface p-3.5 shadow-2xs">
            <div className="grid gap-3 sm:grid-cols-6">
              <input className={`${field} sm:col-span-2`} placeholder={t("variantLabel")} value={v.label}
                onChange={(e) => setVariant(i, { label: e.target.value })} maxLength={80} />
              <input className={field} placeholder={t("sku")} value={v.sku} dir="ltr"
                onChange={(e) => setVariant(i, { sku: e.target.value })} maxLength={64} />
              <input className={field} placeholder={t("price")} value={v.price} dir="ltr" inputMode="decimal" required
                onChange={(e) => setVariant(i, { price: e.target.value })} />
              <input className={field} placeholder={t("oldPrice")} value={v.compareAt} dir="ltr" inputMode="decimal"
                onChange={(e) => setVariant(i, { compareAt: e.target.value })} />
              <div className="flex gap-2">
                <input className={field} type="number" min={0} placeholder={t("stock")} value={v.stock} dir="ltr"
                  onChange={(e) => setVariant(i, { stock: Number(e.target.value) })} />
                {variants.length > 1 && (
                  <button type="button" aria-label={t("remove")} className="px-2 text-red-600 font-bold"
                    onClick={() => setVariants((vs) => vs.filter((_, idx) => idx !== i))}>✕</button>
                )}
              </div>
            </div>

            {/* Associate Color & Photo to Variant */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200/60 text-xs">
              {/* Color Swatch Picker */}
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground/70">Couleur :</span>
                <input
                  type="color"
                  value={v.color || "#000000"}
                  onChange={(e) => {
                    const hex = e.target.value;
                    const named = matchNamedColor(hex);
                    setVariant(i, {
                      color: hex,
                      // If label is empty, suggest the color name automatically!
                      label: v.label || named.name,
                    });
                  }}
                  className="size-7 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                  title="Choisir la couleur"
                />
                <input
                  type="text"
                  placeholder="ex : #ffffff"
                  value={v.color || ""}
                  onChange={(e) => setVariant(i, { color: e.target.value })}
                  className="w-20 rounded-lg border border-slate-200 bg-background px-2 py-1 text-xs"
                />
                {v.color && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {matchNamedColor(v.color).name}
                  </span>
                )}
              </div>

              {/* Photo Selector */}
              {images.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-foreground/70 me-1">Photo liée :</span>
                  {images.map((src, imgIdx) => {
                    const isLinked = v.imageIndex === imgIdx;
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setVariant(i, { imageIndex: isLinked ? null : imgIdx })}
                        className={`relative size-8 rounded-lg overflow-hidden border-2 transition-all ${
                          isLinked
                            ? "border-primary ring-2 ring-primary/30 scale-105"
                            : "border-slate-200 opacity-60 hover:opacity-100 hover:border-slate-400"
                        }`}
                        title={`Associer la photo n°${imgIdx + 1} à cette déclinaison`}
                      >
                        <img src={src} alt="" className="size-full object-cover" />
                        {isLinked && (
                          <span className="absolute inset-0 bg-primary/30 flex items-center justify-center text-[10px] text-white font-bold">
                            ✓
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {v.imageIndex != null && (
                    <button
                      type="button"
                      onClick={() => setVariant(i, { imageIndex: null })}
                      className="text-[11px] text-red-600 hover:underline ms-1"
                    >
                      Détacher
                    </button>
                  )}
                </div>
              )}

              {/* Duplicate variant button */}
              <button
                type="button"
                onClick={() => {
                  const clone = {
                    ...v,
                    id: undefined,
                    label: v.label ? `${v.label} (copie)` : "Nouvelle déclinaison",
                    sku: v.sku ? `${v.sku}-C` : "",
                  };
                  setVariants((vs) => [...vs.slice(0, i + 1), clone, ...vs.slice(i + 1)]);
                }}
                className="ms-auto inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-primary transition"
                title="Dupliquer cette variante avec tous ses réglages"
              >
                <span>📋</span>
                <span>Dupliquer</span>
              </button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setVariants((vs) => [...vs, { ...emptyVariant, price: vs[0]?.price || "49.000", stock: 5 }])}
            className="rounded-theme border bg-background px-4 py-2 text-sm font-semibold hover:bg-slate-50 transition">
            + {t("addVariant")}
          </button>

          <button
            type="button"
            onClick={() => {
              const base = (slug || "PROD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
              setVariants((vs) =>
                vs.map((v, idx) => {
                  const colorTag = v.color ? matchNamedColor(v.color).name.slice(0, 3).toUpperCase() : "";
                  const labelTag = v.label ? v.label.replace(/[^A-Z0-9]/gi, "").slice(0, 4).toUpperCase() : "";
                  const tag = labelTag || colorTag || `V${idx + 1}`;
                  return { ...v, sku: `${base}-${tag}` };
                })
              );
            }}
            className="rounded-theme border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            title="Générer des références SKU propres pour toutes les variantes"
          >
            ⚡ Auto-générer les SKUs
          </button>

          <button
            type="button"
            onClick={() => {
              setVariants((vs) =>
                vs.map((v, idx) => {
                  if (v.label && v.label.trim()) return v;
                  const cName = v.color ? matchNamedColor(v.color).name : "";
                  return { ...v, label: cName || `Variante ${idx + 1}` };
                })
              );
            }}
            className="rounded-theme border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            title="Remplir automatiquement les libellés vides avec le nom de leur couleur"
          >
            🏷️ Compléter libellés vides
          </button>
        </div>
      </section>

      {/* Expiry Date & SEO Social Share Cards */}
      <details className="rounded-theme border bg-surface p-5 space-y-4">
        <summary className="cursor-pointer font-heading text-sm font-bold text-slate-900 flex items-center justify-between">
          <span>🌐 SEO, Partage Social & Date d&apos;expiration (optionnel)</span>
          <span className="text-[11px] font-normal text-slate-500">Google · WhatsApp · Instagram</span>
        </summary>

        <div className="grid gap-4 pt-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700 space-y-1">
            <span>Date d&apos;expiration (Alimentaire / Beauté)</span>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={field}
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 space-y-1">
            <span>Image de partage OpenGraph (optionnel)</span>
            <select
              value={ogImage}
              onChange={(e) => setOgImage(e.target.value)}
              className={field}
            >
              <option value="">Première image du produit (par défaut)</option>
              {images.map((img, i) => (
                <option key={img} value={img}>
                  Photo #{i + 1}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-700 space-y-1 sm:col-span-2">
            <span>Meta Titre SEO ({tab.toUpperCase()})</span>
            <input
              type="text"
              maxLength={160}
              value={seoTitle[tab] ?? ""}
              onChange={(e) => setSeoTitle((prev) => ({ ...prev, [tab]: e.target.value }))}
              placeholder={name[tab] || "Titre affiché sur Google et WhatsApp"}
              className={field}
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 space-y-1 sm:col-span-2">
            <span>Meta Description SEO ({tab.toUpperCase()})</span>
            <textarea
              rows={2}
              maxLength={320}
              value={seoDescription[tab] ?? ""}
              onChange={(e) => setSeoDescription((prev) => ({ ...prev, [tab]: e.target.value }))}
              placeholder={(description[tab] || "").slice(0, 160) || "Résumé accrocheur pour les moteurs de recherche et réseaux sociaux"}
              className={field}
            />
          </label>
        </div>

        {/* Live Google / WhatsApp Preview */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Aperçu Google / WhatsApp</p>
          <p className="text-sm font-bold text-blue-700 truncate">
            {seoTitle[tab] || name[tab] || "Nom du produit"}
          </p>
          <p className="text-[11px] text-emerald-700 truncate">/products/{slug || "produit"}</p>
          <p className="text-xs text-slate-600 line-clamp-2">
            {seoDescription[tab] || (description[tab] || "").slice(0, 160) || "Description du produit affichée lors du partage."}
          </p>
        </div>
      </details>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-theme bg-primary px-6 py-2 text-on-primary disabled:opacity-60">
          {pending ? t("saving") : t("save")}
        </button>
        <button type="button" onClick={() => router.push("/admin/products")} className="px-3 py-2 text-sm underline">
          {t("back")}
        </button>
        {initial?.id && (
          <button type="button" disabled={pending} className="ms-auto text-sm text-red-600 underline"
            onClick={() => { if (confirm(t("confirmDelete"))) start(async () => { await deleteProductAction(initial.id!); }); }}>
            {t("delete")}
          </button>
        )}
      </div>
    </form>
  );
}
