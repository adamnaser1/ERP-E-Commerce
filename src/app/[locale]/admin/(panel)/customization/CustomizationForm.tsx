"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { SingleImageUpload } from "@/components/admin/SingleImageUpload";
import { saveCustomizationAction } from "./actions";
import { FONTS, type CustomSlide, type ThemeTokens } from "@/lib/theme";
import {
  SHOP_TYPES,
  SHOP_TYPE_IDS,
  normalizeShopTypes,
  type CardAspect,
  type ShopTypeId,
} from "@/lib/shop-types";

interface CustomizationInitial {
  logoUrl?: string | null;
  faviconUrl?: string | null;
  tokens?: {
    colors?: ThemeTokens["colors"];
    fonts?: ThemeTokens["fonts"];
    radius?: ThemeTokens["radius"];
    motion?: ThemeTokens["motion"];
    effects3d?: boolean;
    shopTypes?: string[];
    cardAspect?: CardAspect;
    slides?: CustomSlide[];
    ticker?: string[];
  };
}

interface CategorySummary {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
}

const COLOR_PRESETS = [
  {
    name: "Luxe Chic (Par défaut)",
    primary: "#1F3A5F",
    secondary: "#E8DCC8",
    accent: "#C8553D",
    background: "#FFFFFF",
    surface: "#F6F4F0",
    text: "#1A1A1A",
  },
  {
    name: "Noir & Or Impérial",
    primary: "#18181B",
    secondary: "#FEF3C7",
    accent: "#D97706",
    background: "#FFFFFF",
    surface: "#FAFAF9",
    text: "#09090B",
  },
  {
    name: "Émeraude Royale",
    primary: "#064E3B",
    secondary: "#D1FAE5",
    accent: "#F59E0B",
    background: "#FFFFFF",
    surface: "#F0FDF4",
    text: "#022C22",
  },
  {
    name: "Bordeaux & Rose Poudré",
    primary: "#881337",
    secondary: "#FFE4E6",
    accent: "#FB7185",
    background: "#FFFFFF",
    surface: "#FFF1F2",
    text: "#4C0519",
  },
  {
    name: "Bleu Minuit & Cyan",
    primary: "#0C4A6E",
    secondary: "#E0F2FE",
    accent: "#0284C7",
    background: "#FFFFFF",
    surface: "#F0F9FF",
    text: "#082F49",
  },
];

const GRADIENT_PRESETS = [
  { label: "Nuit Étoilée (Noir & Ardoise)", value: "from-slate-950 via-slate-900 to-stone-950" },
  { label: "Ambre & Cuir Sombre", value: "from-amber-950 via-slate-900 to-slate-950" },
  { label: "Indigo Royal", value: "from-slate-900 via-indigo-950 to-slate-950" },
  { label: "Émeraude Profond", value: "from-emerald-950 via-slate-900 to-stone-950" },
  { label: "Rubis Sombre", value: "from-rose-950 via-slate-900 to-stone-950" },
];

export function CustomizationForm({
  tenantId,
  tenantName,
  initial,
  categories = [],
}: {
  tenantId: string;
  tenantName: string;
  initial?: CustomizationInitial;
  categories?: CategorySummary[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"appearance" | "brand" | "slider" | "ticker" | "categories">("appearance");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Brand state
  const [logoUrl, setLogoUrl] = useState<string>(initial?.logoUrl ?? "");
  const [faviconUrl, setFaviconUrl] = useState<string>(initial?.faviconUrl ?? "");

  // Colors state
  const [colors, setColors] = useState({
    primary: initial?.tokens?.colors?.primary ?? "#1F3A5F",
    secondary: initial?.tokens?.colors?.secondary ?? "#E8DCC8",
    accent: initial?.tokens?.colors?.accent ?? "#C8553D",
    background: initial?.tokens?.colors?.background ?? "#FFFFFF",
    surface: initial?.tokens?.colors?.surface ?? "#F6F4F0",
    text: initial?.tokens?.colors?.text ?? "#1A1A1A",
  });

  // Fonts & styles
  const [headingFont, setHeadingFont] = useState(initial?.tokens?.fonts?.heading ?? "Playfair Display");
  const [bodyFont, setBodyFont] = useState(initial?.tokens?.fonts?.body ?? "Inter");
  const [radius, setRadius] = useState<"none" | "sm" | "md" | "lg" | "full">(initial?.tokens?.radius ?? "md");
  const [motion, setMotion] = useState<"none" | "subtle" | "rich">(initial?.tokens?.motion ?? "subtle");
  const [effects3d, setEffects3d] = useState<boolean>(initial?.tokens?.effects3d ?? false);
  const [shopTypes, setShopTypes] = useState<ShopTypeId[]>(() => normalizeShopTypes(initial?.tokens?.shopTypes));
  const [cardAspect, setCardAspect] = useState<CardAspect>(
    initial?.tokens?.cardAspect ?? SHOP_TYPES[normalizeShopTypes(initial?.tokens?.shopTypes)[0]].cardAspect,
  );

  function toggleShopType(id: ShopTypeId) {
    setShopTypes((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least one shop type selected
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  }

  function applyShopTypePreset(id: ShopTypeId) {
    const def = SHOP_TYPES[id];
    setColors(def.themePreset.colors);
    setHeadingFont(def.themePreset.fonts.heading);
    setBodyFont(def.themePreset.fonts.body);
    setRadius(def.themePreset.radius);
    setCardAspect(def.cardAspect);
  }

  // Ticker announcements
  const [tickerItems, setTickerItems] = useState<string[]>(
    initial?.tokens?.ticker && initial.tokens.ticker.length > 0
      ? initial.tokens.ticker
      : [
          "✨ NOUVELLE COLLECTION 2026 DISPONIBLE",
          "🚚 LIVRAISON OFFERTE DÈS 300 TND D'ACHAT",
          "👑 −5% IMMÉDIAT POUR LES CLIENTS CONNECTÉS",
          "💵 PAIEMENT EN ESPÈCES À LA LIVRAISON",
          "⚡ LIVRAISON EXPRESS EN 48H PARTOUT EN TUNISIE",
          "🛡️ SATISFACTION GARANTIE OU ÉCHANGE SOUS 14 JOURS",
        ]
  );
  const [newTickerText, setNewTickerText] = useState("");

  // Hero Slider
  const defaultSlides: CustomSlide[] = [
    {
      id: "slide-1",
      badge: "Nouvelle Saison 2026",
      badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      title: `${tenantName} · Élégance Intemporelle`,
      subtitle: "Des pièces d'exception sélectionnées pour sublimer votre style au quotidien.",
      ctaText: "Découvrir la collection",
      ctaLink: "/products",
      secondaryText: "Voir les nouveautés",
      secondaryLink: "/products?sort=new",
      imageUrl: "",
      bgGradient: "from-slate-950 via-slate-900 to-stone-950",
      tag: "Édition Limitée",
    },
    {
      id: "slide-2",
      badge: "Privilège Client",
      badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      title: "Bénéficiez de −5% Immédiat sur vos Commandes",
      subtitle: "Connectez-vous à votre espace client et profitez d'une remise exclusive sur chaque commande.",
      ctaText: "Créer mon compte",
      ctaLink: "/login",
      secondaryText: "Explorer le catalogue",
      secondaryLink: "/products",
      imageUrl: "",
      bgGradient: "from-amber-950 via-slate-900 to-slate-950",
      tag: "Avantage Membre",
    },
    {
      id: "slide-3",
      badge: "Livraison Rapide",
      badgeColor: "bg-sky-500/10 text-sky-400 border-sky-500/20",
      title: "Paiement à la Livraison Partout en Tunisie",
      subtitle: "Commandez en quelques clics sans carte bancaire et réglez en espèces à la réception de votre colis.",
      ctaText: "Commander maintenant",
      ctaLink: "/products",
      secondaryText: "Nos engagements",
      secondaryLink: "/#trust",
      imageUrl: "",
      bgGradient: "from-slate-900 via-indigo-950 to-slate-950",
      tag: "Service Express 48h",
    },
  ];

  const [slides, setSlides] = useState<CustomSlide[]>(
    initial?.tokens?.slides && initial.tokens.slides.length > 0
      ? initial.tokens.slides
      : defaultSlides
  );

  // Active slide being edited in Hero tab
  const [editingSlideIndex, setEditingSlideIndex] = useState(0);

  function handleSave() {
    setSuccessMsg(null);
    setErrorMsg(null);

    startTransition(async () => {
      const payload = {
        logoUrl: logoUrl.trim() || null,
        faviconUrl: faviconUrl.trim() || null,
        colors,
        fonts: {
          heading: headingFont,
          body: bodyFont,
        },
        radius,
        motion,
        effects3d,
        shopTypes,
        cardAspect,
        slides,
        ticker: tickerItems.filter((t) => t.trim().length > 0),
      };

      const res = await saveCustomizationAction(payload);
      if (!res.ok) {
        const err = res as { ok: false; error: string; details?: string };
        setErrorMsg("Échec de l'enregistrement de la personnalisation : " + (err.details || err.error));
      } else {
        setSuccessMsg("✨ Personnalisation enregistrée avec succès ! Votre boutique est à jour.");
        router.refresh();
      }
    });
  }

  function addTickerItem() {
    if (!newTickerText.trim()) return;
    setTickerItems([...tickerItems, newTickerText.trim()]);
    setNewTickerText("");
  }

  function removeTickerItem(idx: number) {
    setTickerItems(tickerItems.filter((_, i) => i !== idx));
  }

  function addSlide() {
    const newSlide: CustomSlide = {
      id: `slide-${Date.now()}`,
      badge: "Exclusivité",
      badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      title: "Nouvelle Découverte",
      subtitle: "Offres irrésistibles sur notre sélection exclusive.",
      ctaText: "Explorer",
      ctaLink: "/products",
      secondaryText: "",
      secondaryLink: "",
      imageUrl: "",
      bgGradient: "from-slate-950 via-slate-900 to-stone-950",
      tag: "Nouveau",
    };
    setSlides([...slides, newSlide]);
    setEditingSlideIndex(slides.length);
  }

  function removeSlide(idx: number) {
    if (slides.length <= 1) {
      alert("Vous devez conserver au moins une slide.");
      return;
    }
    const next = slides.filter((_, i) => i !== idx);
    setSlides(next);
    setEditingSlideIndex(Math.max(0, idx - 1));
  }

  function updateSlide(idx: number, patch: Partial<CustomSlide>) {
    setSlides(slides.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  return (
    <div className="space-y-8 pb-24">
      {/* Top Header with Save button */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            Personnalisation Complète
          </span>
          <h1 className="font-heading text-3xl font-extrabold text-slate-900 mt-0.5">
            Apparence & Vitrine de la Boutique
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Personnalisez votre logo, vos couleurs, votre carrousel d'accueil, votre texte défilant et vos visuels de catégories.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>👁️</span>
            <span>Voir la boutique</span>
          </a>
          <button
            type="button"
            disabled={pending}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-slate-950/20 hover:bg-slate-800 active:scale-95 transition disabled:opacity-60"
          >
            <span>💾</span>
            <span>{pending ? "Enregistrement..." : "Enregistrer les modifications"}</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900 flex items-center justify-between shadow-2xs">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:text-emerald-950">✕</button>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs font-semibold text-rose-900 flex items-center justify-between shadow-2xs">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-700 hover:text-rose-950">✕</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200/80 pb-3">
        {[
          { key: "appearance", label: "🎨 Couleurs & Style", desc: "Palette et polices" },
          { key: "brand", label: "🖼️ Logo & Favicon", desc: "Identité de marque" },
          { key: "slider", label: "🎠 Carrousel d'Accueil", desc: "Photos et titres des slides" },
          { key: "ticker", label: "📢 Bannière Défilante", desc: "Annonces & promos" },
          { key: "categories", label: "🏷️ Photos Catégories", desc: "Images d'accueil" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as any)}
            className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
              activeTab === tab.key
                ? "bg-slate-900 text-white shadow-md shadow-slate-950/15"
                : "border border-slate-200/70 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ========================================================== */}
      {/* TAB 1: APPEARANCE & COLORS */}
      {/* ========================================================== */}
      {activeTab === "appearance" && (
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            {/* Multi-select Shop Types & Industry Presets */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>🏪</span>
                    <span>Activité(s) de la Boutique (Multi-Choix)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Sélectionnez un ou plusieurs secteurs (ex : Mode + Parfums). Les générateurs de variantes, fiches techniques, unités et formats s&apos;adaptent automatiquement.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => applyShopTypePreset(shopTypes[0])}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/15 transition"
                >
                  <span>⚡</span>
                  <span>Appliquer le thème {SHOP_TYPES[shopTypes[0]].name.fr}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {SHOP_TYPE_IDS.map((id) => {
                  const item = SHOP_TYPES[id];
                  const selected = shopTypes.includes(id);
                  const isPrimary = shopTypes[0] === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleShopType(id)}
                      className={`group relative flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-start transition ${
                        selected
                          ? "border-slate-900 bg-slate-900/5 ring-1 ring-slate-900"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-lg">{item.icon}</span>
                        <div className="flex items-center gap-1">
                          {isPrimary && (
                            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
                              Principal
                            </span>
                          )}
                          <span
                            className={`flex size-4 items-center justify-center rounded-full text-[10px] font-bold ${
                              selected ? "bg-slate-900 text-white" : "border border-slate-300 bg-white"
                            }`}
                          >
                            {selected ? "✓" : ""}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-slate-900">{item.name.fr}</span>
                      <span className="text-[11px] leading-snug text-slate-500">{item.description.fr}</span>
                    </button>
                  );
                })}
              </div>

              {/* Card Aspect Ratio */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-800">Format des cartes produits</div>
                  <div className="text-[11px] text-slate-500">Adapte le ratio photo sur la vitrine selon vos articles</div>
                </div>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: "portrait", label: "Portrait 4:5 (Mode)" },
                      { id: "square", label: "Carré 1:1 (Tech / Épicerie / Bijoux)" },
                      { id: "landscape", label: "Paysage 4:3 (Mobilier / Packs)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCardAspect(opt.id)}
                      className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                        cardAspect === opt.id
                          ? "bg-slate-900 text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Presets */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span>✨</span>
                <span>Palettes Prédéfinies (1-Clic)</span>
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Sélectionnez un style prêt à l'emploi conçu par nos designers ou personnalisez chaque couleur individuellement.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setColors({
                        primary: preset.primary,
                        secondary: preset.secondary,
                        accent: preset.accent,
                        background: preset.background,
                        surface: preset.surface,
                        text: preset.text,
                      });
                    }}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 p-3.5 text-start hover:border-slate-400 hover:shadow-xs transition"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-800">{preset.name}</p>
                      <p className="text-[10px] text-slate-400">{preset.primary}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="size-5 rounded-full border border-black/10 shadow-xs" style={{ backgroundColor: preset.primary }} />
                      <span className="size-5 rounded-full border border-black/10 shadow-xs" style={{ backgroundColor: preset.accent }} />
                      <span className="size-5 rounded-full border border-black/10 shadow-xs" style={{ backgroundColor: preset.surface }} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Detailed Color Pickers */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
              <h2 className="text-sm font-bold text-slate-900">Palette Personnalisée</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: "primary", label: "Couleur Principale (Boutons & Actions)", desc: "Utilisée pour les boutons d'action et éléments clés" },
                  { key: "accent", label: "Couleur d'Accentuation (Badges & Promos)", desc: "Pour les promotions, réductions et étiquettes" },
                  { key: "secondary", label: "Couleur Secondaire", desc: "Touches subtiles et fonds secondaires" },
                  { key: "background", label: "Fond Général du Site", desc: "Couleur de fond globale des pages" },
                  { key: "surface", label: "Fond des Cartes & Boîtes", desc: "Couleur des cartes de produits et conteneurs" },
                  { key: "text", label: "Couleur du Texte", desc: "Couleur principale pour les paragraphes et textes" },
                ].map((item) => (
                  <div key={item.key} className="rounded-2xl border border-slate-200/70 p-3.5 bg-slate-50/40">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-800">{item.label}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={(colors as any)[item.key]}
                          onChange={(e) => setColors({ ...colors, [item.key]: e.target.value })}
                          className="size-7 cursor-pointer rounded-lg border-0 bg-transparent"
                        />
                        <span className="text-xs font-mono font-semibold text-slate-600">
                          {(colors as any)[item.key]}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Typography & Style */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
              <h2 className="text-sm font-bold text-slate-900">Typographie & Effets</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Police des Titres</label>
                  <select
                    value={headingFont}
                    onChange={(e) => setHeadingFont(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    {FONTS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Police du Corps de Texte</label>
                  <select
                    value={bodyFont}
                    onChange={(e) => setBodyFont(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    {FONTS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Style d'Arrondi des Coins</label>
                  <select
                    value={radius}
                    onChange={(e) => setRadius(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    <option value="none">Carré (0px)</option>
                    <option value="sm">Léger (4px)</option>
                    <option value="md">Standard Moderne (10px)</option>
                    <option value="lg">Généreux & Chic (18px)</option>
                    <option value="full">Pilule Complète</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Intensité des Animations</label>
                  <select
                    value={motion}
                    onChange={(e) => setMotion(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    <option value="none">Désactivées</option>
                    <option value="subtle">Subtiles & Fluides (Recommandé)</option>
                    <option value="rich">Riches & Dynamiques</option>
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={effects3d}
                    onChange={(e) => setEffects3d(e.target.checked)}
                    className="size-4 rounded text-slate-900"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800">Effets d'inclinaison 3D au survol des cartes</span>
                    <p className="text-[11px] text-slate-500">Donne un effet de relief interactif aux cartes de produits lors du survol de la souris.</p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Live Preview Column */}
          <div className="space-y-4">
            <div className="sticky top-20 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-lg">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Aperçu en Direct</span>
              <h3 className="text-sm font-bold text-slate-900 mt-1 mb-4">Rendu de la Carte Produit</h3>

              {/* Mockup Card */}
              <div
                className="overflow-hidden rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 transition"
                style={{ backgroundColor: colors.surface }}
              >
                <div className="relative aspect-square w-full rounded-xl bg-slate-200/70 overflow-hidden flex items-center justify-center text-slate-400 text-3xl">
                  👟
                  <span
                    className="absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs"
                    style={{ backgroundColor: colors.accent }}
                  >
                    −20%
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Sneakers</span>
                  <h4 className="font-bold text-sm" style={{ color: colors.text }}>
                    Chaussure Urbaine Chic
                  </h4>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-sm font-extrabold" style={{ color: colors.primary }}>
                      120,000 TND
                    </span>
                    <span className="text-xs text-slate-400 line-through">150,000 TND</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                  style={{ backgroundColor: colors.primary }}
                >
                  Ajouter au panier
                </button>
              </div>

              {/* Mockup Banner */}
              <div
                className="mt-4 rounded-xl p-3 text-center text-xs font-semibold"
                style={{ backgroundColor: colors.secondary, color: colors.primary }}
              >
                👑 Avantage Membre : −5% supplémentaire
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 2: BRAND & LOGO */}
      {/* ========================================================== */}
      {activeTab === "brand" && (
        <div className="max-w-2xl space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-6">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Logo de la Boutique</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Affiché en haut de toutes les pages dans l'en-tête client. Format recommandé : PNG transparent ou SVG.
              </p>
            </div>

            <SingleImageUpload
              tenantId={tenantId}
              value={logoUrl}
              onChange={(url) => setLogoUrl(url)}
              folder="brand"
              aspect="banner"
              placeholderText="Téléverser votre logo officiel"
            />

            {/* Header Preview */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Aperçu dans l'en-tête client :
              </span>
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
                {logoUrl ? (
                  <img src={logoUrl} alt={tenantName} className="h-8 w-auto object-contain" />
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white font-bold text-sm">
                      {tenantName.slice(0, 1)}
                    </div>
                    <span className="font-heading font-bold text-slate-900">{tenantName}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <span className="rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">Accueil</span>
                  <span className="rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">Produits</span>
                  <span className="rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-bold text-white">Panier</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-6">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Favicon (Icône de l'Onglet Navigateur)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Affiché dans l'onglet du navigateur des visiteurs. Format carré recommandé (32x32 ou 64x64 px).
              </p>
            </div>

            <SingleImageUpload
              tenantId={tenantId}
              value={faviconUrl}
              onChange={(url) => setFaviconUrl(url)}
              folder="brand"
              aspect="icon"
              placeholderText="Téléverser favicon (ICO, PNG)"
            />
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 3: HERO SLIDER (CARROUSEL) */}
      {/* ========================================================== */}
      {activeTab === "slider" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Diapositives du Carrousel d'Accueil</h2>
              <p className="text-xs text-slate-500">
                Personnalisez les photos, textes, étiquettes et boutons des slides de votre page d'accueil.
              </p>
            </div>
            <button
              type="button"
              onClick={addSlide}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
            >
              <span>+</span>
              <span>Ajouter une slide</span>
            </button>
          </div>

          {/* Slide selector pills */}
          <div className="flex flex-wrap gap-2">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setEditingSlideIndex(idx)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  editingSlideIndex === idx
                    ? "bg-slate-900 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>Slide #{idx + 1}</span>
                <span className="text-[10px] opacity-75 truncate max-w-28">{s.title}</span>
              </button>
            ))}
          </div>

          {/* Currently selected slide editor */}
          {slides[editingSlideIndex] && (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-sm text-slate-900">
                    Configuration de la Diapositive #{editingSlideIndex + 1}
                  </h3>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlide(editingSlideIndex)}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 underline"
                    >
                      Supprimer cette slide
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Badge d'en-tête</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].badge}
                      onChange={(e) => updateSlide(editingSlideIndex, { badge: e.target.value })}
                      placeholder="Nouvelle Saison 2026"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Tag / Étiquette</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].tag}
                      onChange={(e) => updateSlide(editingSlideIndex, { tag: e.target.value })}
                      placeholder="Édition Limitée"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Titre Principal *</label>
                  <input
                    type="text"
                    value={slides[editingSlideIndex].title}
                    onChange={(e) => updateSlide(editingSlideIndex, { title: e.target.value })}
                    placeholder="Boutique adam · Élégance Intemporelle"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Sous-titre / Description</label>
                  <textarea
                    rows={2}
                    value={slides[editingSlideIndex].subtitle}
                    onChange={(e) => updateSlide(editingSlideIndex, { subtitle: e.target.value })}
                    placeholder="Des pièces d'exception sélectionnées pour sublimer votre style..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-primary"
                  />
                </div>

                {/* Photo / Image */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
                  <SingleImageUpload
                    tenantId={tenantId}
                    value={slides[editingSlideIndex].imageUrl}
                    onChange={(url) => updateSlide(editingSlideIndex, { imageUrl: url })}
                    label="Photo d'illustration ou d'arrière-plan de la slide"
                    folder="slides"
                    aspect="video"
                    placeholderText="Téléverser une grande photo pour cette slide"
                  />
                </div>

                {/* Background Gradient */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Ambiance Dégradée de Fond</label>
                  <select
                    value={slides[editingSlideIndex].bgGradient}
                    onChange={(e) => updateSlide(editingSlideIndex, { bgGradient: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {GRADIENT_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>

                {/* Buttons CTAs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Bouton Principal (Texte)</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].ctaText}
                      onChange={(e) => updateSlide(editingSlideIndex, { ctaText: e.target.value })}
                      placeholder="Découvrir la collection"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Bouton Principal (Lien)</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].ctaLink}
                      onChange={(e) => updateSlide(editingSlideIndex, { ctaLink: e.target.value })}
                      placeholder="/products"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Bouton Secondaire (Optionnel)</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].secondaryText || ""}
                      onChange={(e) => updateSlide(editingSlideIndex, { secondaryText: e.target.value })}
                      placeholder="Voir les nouveautés"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Bouton Secondaire (Lien)</label>
                    <input
                      type="text"
                      value={slides[editingSlideIndex].secondaryLink || ""}
                      onChange={(e) => updateSlide(editingSlideIndex, { secondaryLink: e.target.value })}
                      placeholder="/products?sort=new"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Live Slide Preview */}
              <div className="space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Aperçu Visuel de la Slide</span>
                <div
                  className={`relative min-h-[360px] overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br ${slides[editingSlideIndex].bgGradient} p-6 shadow-xl flex flex-col justify-between text-white`}
                >
                  {slides[editingSlideIndex].imageUrl && (
                    <div className="absolute inset-0 z-0 overflow-hidden">
                      <img
                        src={slides[editingSlideIndex].imageUrl}
                        alt=""
                        className="size-full object-cover opacity-40 scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/80 to-transparent" />
                    </div>
                  )}

                  <div className="relative z-10 space-y-3">
                    <div className="flex gap-2">
                      <span className="rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-bold">
                        {slides[editingSlideIndex].badge}
                      </span>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-white/80">
                        {slides[editingSlideIndex].tag}
                      </span>
                    </div>

                    <h4 className="font-heading text-xl font-bold tracking-tight">
                      {slides[editingSlideIndex].title}
                    </h4>

                    <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
                      {slides[editingSlideIndex].subtitle}
                    </p>
                  </div>

                  <div className="relative z-10 flex flex-wrap gap-2 pt-4">
                    <div className="rounded-xl bg-white px-4 py-2 text-[11px] font-bold text-slate-950 shadow">
                      {slides[editingSlideIndex].ctaText} →
                    </div>
                    {slides[editingSlideIndex].secondaryText && (
                      <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[11px] font-medium text-white">
                        {slides[editingSlideIndex].secondaryText}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 4: TICKER (BANNIÈRE DÉFILANTE) */}
      {/* ========================================================== */}
      {activeTab === "ticker" && (
        <div className="max-w-3xl space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Messages de la Bannière Défilante</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bandeau animé tout en haut du site pour annoncer vos offres spéciales, la livraison gratuite, et les avantages clients.
              </p>
            </div>

            {/* Live Ticker Preview */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3 overflow-hidden shadow-sm">
              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1.5">Aperçu en direct :</span>
              <div className="flex gap-6 whitespace-nowrap overflow-x-auto text-xs font-semibold text-slate-200 py-1">
                {tickerItems.map((item, idx) => (
                  <span key={idx} className="flex items-center gap-3">
                    <span>{item}</span>
                    <span className="text-amber-400">✦</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Add message input */}
            <div className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={newTickerText}
                onChange={(e) => setNewTickerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTickerItem();
                  }
                }}
                placeholder="Ex: 🔥 VENTE FLASH : -30% SUR TOUT LE SITE CE WEEK-END !"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={addTickerItem}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
              >
                + Ajouter
              </button>
            </div>

            {/* Quick Templates */}
            <div>
              <span className="text-[11px] font-bold text-slate-500 block mb-2">Modèles suggérés à ajouter en 1 clic :</span>
              <div className="flex flex-wrap gap-2">
                {[
                  "🔥 VENTES PRIVÉES EXCLUSIVES EN COURS",
                  "🚚 LIVRAISON OFFERTE DÈS 200 TND",
                  "👑 REMISE IMMÉDIATE POUR LES MEMBRES CONNECTÉS",
                  "⚡ EXPÉDITION SOUS 24H EN TUNISIE",
                  "🎁 CADEAU OFFERT POUR LES 50 PREMIÈRES COMMANDES",
                ].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => {
                      if (!tickerItems.includes(tpl)) {
                        setTickerItems([...tickerItems, tpl]);
                      }
                    }}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 transition"
                  >
                    + {tpl}
                  </button>
                ))}
              </div>
            </div>

            {/* Items List */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-800 block">Messages actuellement configurés ({tickerItems.length}) :</span>
              {tickerItems.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-800"
                >
                  <span className="font-medium truncate mr-3">{item}</span>
                  <button
                    type="button"
                    onClick={() => removeTickerItem(idx)}
                    className="text-slate-400 hover:text-rose-600 transition"
                    title="Supprimer ce message"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* TAB 5: CATEGORIES QUICK REVIEW */}
      {/* ========================================================== */}
      {activeTab === "categories" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Photos des Catégories sur la Page d'Accueil</h2>
              <p className="text-xs text-slate-500">
                Chaque catégorie peut afficher une belle photo sur la page d'accueil client pour inviter vos visiteurs à explorer le catalogue.
              </p>
            </div>
            <a
              href="/admin/categories"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
            >
              <span>⚙️</span>
              <span>Gérer les catégories</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:shadow-md"
              >
                <div className="relative aspect-video w-full rounded-2xl bg-slate-100 overflow-hidden mb-3">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex size-full flex-col items-center justify-center text-slate-400 gap-1">
                      <span className="text-2xl">🏷️</span>
                      <span className="text-[10px] font-medium">Aucune photo</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-xs text-slate-900">{cat.name}</h3>
                    <p className="text-[10px] text-slate-400 font-mono">/{cat.slug}</p>
                  </div>
                  <a
                    href={`/admin/categories/${cat.id}`}
                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-slate-800 transition"
                  >
                    Modifier
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
