import type { FONTS } from "@/lib/theme";

export const SHOP_TYPE_IDS = [
  "fashion",
  "beauty",
  "electronics",
  "food",
  "home",
  "jewelry",
  "sports",
  "books",
  "general",
] as const;

export type ShopTypeId = (typeof SHOP_TYPE_IDS)[number];
export type CardAspect = "portrait" | "square" | "landscape";

export interface VariantPresetGroup {
  id: string;
  label: { fr: string; en: string; ar: string };
  options: string[];
  supportsColor?: boolean;
}

export interface ShopTypeDefinition {
  id: ShopTypeId;
  icon: string;
  name: { fr: string; en: string; ar: string };
  description: { fr: string; en: string; ar: string };
  cardAspect: CardAspect;
  themePreset: {
    colors: {
      primary: string;
      secondary: string;
      accent: string;
      background: string;
      surface: string;
      text: string;
    };
    fonts: { heading: (typeof FONTS)[number]; body: (typeof FONTS)[number] };
    radius: "none" | "sm" | "md" | "lg" | "full";
  };
  /** Suggested specification keys shown as 1-click pills in ProductForm */
  suggestedSpecs: {
    fr: string[];
    en: string[];
    ar: string[];
  };
  /** Default unit labels relevant to this shop type */
  suggestedUnits: string[];
  /** Variant generator presets */
  variantPresets: VariantPresetGroup[];
}

export const SHOP_TYPES: Record<ShopTypeId, ShopTypeDefinition> = {
  fashion: {
    id: "fashion",
    icon: "👗",
    name: { fr: "Mode & Vêtements", en: "Fashion & Apparel", ar: "أزياء وملابس" },
    description: {
      fr: "Prêt-à-porter, chaussures, coupes et tailles",
      en: "Clothing, footwear, sizes & colorways",
      ar: "ملابس وأحذية ومقاسات وألوان",
    },
    cardAspect: "portrait",
    themePreset: {
      colors: {
        primary: "#18181B",
        secondary: "#F5F0EB",
        accent: "#B45309",
        background: "#FFFFFF",
        surface: "#FAF9F7",
        text: "#18181B",
      },
      fonts: { heading: "Playfair Display", body: "Inter" },
      radius: "sm",
    },
    suggestedSpecs: {
      fr: ["Matière", "Coupe", "Saison", "Entretien", "Origine"],
      en: ["Material", "Fit", "Season", "Care", "Origin"],
      ar: ["الخامة", "القصة", "الموسم", "العناية", "بلد الصنع"],
    },
    suggestedUnits: ["pièce", "lot"],
    variantPresets: [
      {
        id: "clothing_sizes",
        label: { fr: "Tailles vêtements", en: "Clothing sizes", ar: "مقاسات الملابس" },
        options: ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"],
        supportsColor: true,
      },
      {
        id: "shoe_sizes",
        label: { fr: "Pointures chaussures", en: "Shoe sizes", ar: "مقاسات الأحذية" },
        options: ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"],
        supportsColor: true,
      },
    ],
  },
  beauty: {
    id: "beauty",
    icon: "✨",
    name: { fr: "Parfums & Cosmétiques", en: "Perfumes & Beauty", ar: "عطور ومستحضرات تجميل" },
    description: {
      fr: "Parfums, soins, maquillage, contenances en ml",
      en: "Fragrances, skincare, makeup & volumes",
      ar: "عطور، عناية بالبشرة، مكياج وأحجام",
    },
    cardAspect: "portrait",
    themePreset: {
      colors: {
        primary: "#881337",
        secondary: "#FFE4E6",
        accent: "#D97706",
        background: "#FFFFFF",
        surface: "#FFF8F9",
        text: "#271018",
      },
      fonts: { heading: "Playfair Display", body: "Poppins" },
      radius: "lg",
    },
    suggestedSpecs: {
      fr: ["Contenance", "Notes olfactives", "Type de peau", "Ingrédients clés", "Tenue"],
      en: ["Volume", "Fragrance notes", "Skin type", "Key ingredients", "Longevity"],
      ar: ["السعة", "المكونات العطرية", "نوع البشرة", "المكونات الأساسية", "الثبات"],
    },
    suggestedUnits: ["ml", "g", "coffret"],
    variantPresets: [
      {
        id: "perfume_volumes",
        label: { fr: "Contenances (ml)", en: "Volumes (ml)", ar: "الأحجام (مل)" },
        options: ["15 ml", "30 ml", "50 ml", "75 ml", "100 ml", "150 ml", "200 ml"],
        supportsColor: false,
      },
      {
        id: "beauty_shades",
        label: { fr: "Teintes / Formats", en: "Shades / Formats", ar: "الدرجات / الأشكال" },
        options: ["01 Naturel", "02 Doré", "03 Ambre", "Format Voyage", "Coffret Cadeau"],
        supportsColor: true,
      },
    ],
  },
  electronics: {
    id: "electronics",
    icon: "📱",
    name: { fr: "High-Tech & Électronique", en: "Electronics & Tech", ar: "إلكترونيات وتقنية" },
    description: {
      fr: "Smartphones, PC, audio, stockage et garantie",
      en: "Devices, audio, storage & warranty specs",
      ar: "هواتف، حواسيب، صوتيات وضمان",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#0F172A",
        secondary: "#E0F2FE",
        accent: "#0284C7",
        background: "#FFFFFF",
        surface: "#F8FAFC",
        text: "#0F172A",
      },
      fonts: { heading: "Montserrat", body: "Inter" },
      radius: "md",
    },
    suggestedSpecs: {
      fr: ["Marque", "Modèle", "Garantie", "Processeur / Puissance", "Connectivité", "État"],
      en: ["Brand", "Model", "Warranty", "Processor / Power", "Connectivity", "Condition"],
      ar: ["العلامة التجارية", "الموديل", "الضمان", "المعالج / القوة", "الاتصال", "الحالة"],
    },
    suggestedUnits: ["pièce", "pack"],
    variantPresets: [
      {
        id: "storage_tiers",
        label: { fr: "Capacité / Stockage", en: "Storage / Capacity", ar: "السعة التخزينية" },
        options: ["64 GB", "128 GB", "256 GB", "512 GB", "1 TB", "2 TB"],
        supportsColor: true,
      },
    ],
  },
  food: {
    id: "food",
    icon: "☕",
    name: { fr: "Épicerie, Café & Alimentation", en: "Food, Coffee & Grocery", ar: "بقالة، قهوة ومواد غذائية" },
    description: {
      fr: "Vente au poids (kg/g), packs, boissons et terroir",
      en: "Weight pricing (kg/g), packs & gourmet goods",
      ar: "بيع بالوزن (كغ/غ)، عبوات ومنتجات غذائية",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#064E3B",
        secondary: "#ECFDF5",
        accent: "#D97706",
        background: "#FFFFFF",
        surface: "#F7FAF8",
        text: "#052E16",
      },
      fonts: { heading: "Poppins", body: "Inter" },
      radius: "lg",
    },
    suggestedSpecs: {
      fr: ["Origine", "Poids net", "Ingrédients", "Allergènes", "Conservation", "Date limite"],
      en: ["Origin", "Net weight", "Ingredients", "Allergens", "Storage", "Shelf life"],
      ar: ["المنشأ", "الوزن الصافي", "المكونات", "مسببات الحساسية", "الحفظ", "مدة الصلاحية"],
    },
    suggestedUnits: ["kg", "g", "L", "ml", "pack", "boîte"],
    variantPresets: [
      {
        id: "weights_packs",
        label: { fr: "Poids & Lots", en: "Weights & Packs", ar: "الأوزان والعبوات" },
        options: ["100 g", "250 g", "500 g", "1 kg", "Pack x6", "Pack x12"],
        supportsColor: false,
      },
    ],
  },
  home: {
    id: "home",
    icon: "🛋️",
    name: { fr: "Maison & Décoration", en: "Home & Decor", ar: "منزل وديكور" },
    description: {
      fr: "Mobilier, luminaire, textile maison et dimensions",
      en: "Furniture, lighting, decor & dimensions",
      ar: "أثاث، إضاءة، ديكور وأبعاد",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#44403C",
        secondary: "#F5F5F4",
        accent: "#B45309",
        background: "#FFFFFF",
        surface: "#FAFAF9",
        text: "#1C1917",
      },
      fonts: { heading: "Playfair Display", body: "Inter" },
      radius: "md",
    },
    suggestedSpecs: {
      fr: ["Dimensions", "Matériau", "Poids", "Finition", "Montage"],
      en: ["Dimensions", "Material", "Weight", "Finish", "Assembly"],
      ar: ["الأبعاد", "المادة", "الوزن", "التشطيب", "التركيب"],
    },
    suggestedUnits: ["pièce", "m", "m²", "set"],
    variantPresets: [
      {
        id: "home_dimensions",
        label: { fr: "Formats / Dimensions", en: "Formats / Dimensions", ar: "المقاسات / الأبعاد" },
        options: ["Petit (S)", "Moyen (M)", "Grand (L)", "90x190 cm", "140x200 cm", "160x200 cm"],
        supportsColor: true,
      },
    ],
  },
  jewelry: {
    id: "jewelry",
    icon: "💎",
    name: { fr: "Bijoux & Montres", en: "Jewelry & Watches", ar: "مجوهرات وساعات" },
    description: {
      fr: "Bagues, colliers, montres, métaux et pierres",
      en: "Rings, necklaces, watches & precious metals",
      ar: "خواتم، قلائد، ساعات ومعادن ثمينة",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#1C1917",
        secondary: "#FEF3C7",
        accent: "#D97706",
        background: "#FFFFFF",
        surface: "#FCFBF7",
        text: "#1C1917",
      },
      fonts: { heading: "Playfair Display", body: "Inter" },
      radius: "sm",
    },
    suggestedSpecs: {
      fr: ["Métal", "Pierre", "Poids (g)", "Longueur / Diamètre", "Poinçon"],
      en: ["Metal", "Gemstone", "Weight (g)", "Length / Diameter", "Hallmark"],
      ar: ["المعدن", "الحجر", "الوزن (غ)", "الطول / القطر", "الختم"],
    },
    suggestedUnits: ["pièce", "paire", "g"],
    variantPresets: [
      {
        id: "ring_sizes",
        label: { fr: "Tailles bagues / bracelets", en: "Ring / Bracelet sizes", ar: "مقاسات الخواتم والأساور" },
        options: ["50", "52", "54", "56", "58", "60", "Ajustable"],
        supportsColor: true,
      },
    ],
  },
  sports: {
    id: "sports",
    icon: "🏋️",
    name: { fr: "Sport & Fitness", en: "Sports & Fitness", ar: "رياضة ولياقة" },
    description: {
      fr: "Équipements, nutrition sportive et accessoires",
      en: "Gear, supplements & athletic accessories",
      ar: "معدات رياضية، مكملات وإكسسوارات",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#1E293B",
        secondary: "#DBEAFE",
        accent: "#EA580C",
        background: "#FFFFFF",
        surface: "#F8FAFC",
        text: "#0F172A",
      },
      fonts: { heading: "Montserrat", body: "Inter" },
      radius: "md",
    },
    suggestedSpecs: {
      fr: ["Discipline", "Matériau", "Poids / Charge", "Niveau", "Garantie"],
      en: ["Sport", "Material", "Weight / Load", "Level", "Warranty"],
      ar: ["الرياضة", "المادة", "الوزن / الحمولة", "المستوى", "الضمان"],
    },
    suggestedUnits: ["pièce", "paire", "kg", "pot"],
    variantPresets: [
      {
        id: "sport_weights",
        label: { fr: "Poids / Tailles", en: "Weights / Sizes", ar: "الأوزان / المقاسات" },
        options: ["2 kg", "5 kg", "10 kg", "15 kg", "20 kg", "Standard"],
        supportsColor: true,
      },
    ],
  },
  books: {
    id: "books",
    icon: "📚",
    name: { fr: "Librairie & Papeterie", en: "Books & Stationery", ar: "كتب وقرطاسية" },
    description: {
      fr: "Livres, fournitures, cahiers et éditions",
      en: "Books, notebooks, editions & stationery",
      ar: "كتب، دفاتر، إصدارات وقرطاسية",
    },
    cardAspect: "portrait",
    themePreset: {
      colors: {
        primary: "#312E81",
        secondary: "#EEF2FF",
        accent: "#D97706",
        background: "#FFFFFF",
        surface: "#FAFAFF",
        text: "#1E1B4B",
      },
      fonts: { heading: "Playfair Display", body: "Inter" },
      radius: "sm",
    },
    suggestedSpecs: {
      fr: ["Auteur", "Éditeur", "Pages", "Langue", "Format", "ISBN"],
      en: ["Author", "Publisher", "Pages", "Language", "Format", "ISBN"],
      ar: ["المؤلف", "الناشر", "عدد الصفحات", "اللغة", "الصيغة", "ردمك"],
    },
    suggestedUnits: ["exemplaire", "lot"],
    variantPresets: [
      {
        id: "book_formats",
        label: { fr: "Formats d'édition", en: "Edition formats", ar: "صيغ الإصدار" },
        options: ["Broché", "Relié", "Poche", "Édition Collector"],
        supportsColor: false,
      },
    ],
  },
  general: {
    id: "general",
    icon: "🛍️",
    name: { fr: "Boutique Multi-Rayons", en: "General & Multi-Category", ar: "متجر متعدد الأقسام" },
    description: {
      fr: "Polyvalent pour tout type d'articles et variantes",
      en: "Versatile setup for any catalog & options",
      ar: "إعداد مرن لجميع أنواع المنتجات",
    },
    cardAspect: "square",
    themePreset: {
      colors: {
        primary: "#1F3A5F",
        secondary: "#E8DCC8",
        accent: "#C8553D",
        background: "#FFFFFF",
        surface: "#F6F4F0",
        text: "#1A1A1A",
      },
      fonts: { heading: "Montserrat", body: "Inter" },
      radius: "md",
    },
    suggestedSpecs: {
      fr: ["Marque", "Modèle", "Dimensions", "Matériau", "Garantie", "Origine"],
      en: ["Brand", "Model", "Dimensions", "Material", "Warranty", "Origin"],
      ar: ["العلامة", "الموديل", "الأبعاد", "المادة", "الضمان", "المنشأ"],
    },
    suggestedUnits: ["pièce", "pack", "kg", "L"],
    variantPresets: [
      {
        id: "general_options",
        label: { fr: "Options standards", en: "Standard options", ar: "خيارات قياسية" },
        options: ["Standard", "Compact", "Pro", "Lot x2", "Lot x5"],
        supportsColor: true,
      },
    ],
  },
};

export const UNIT_OPTIONS = [
  { value: "", label: { fr: "Par article (standard)", en: "Per item (standard)", ar: "بالقطعة (افتراضي)" } },
  { value: "pièce", label: { fr: "Pièce (/ pièce)", en: "Piece (/ pc)", ar: "قطعة" } },
  { value: "kg", label: { fr: "Kilogramme (/ kg)", en: "Kilogram (/ kg)", ar: "كيلوغرام (/ كغ)" } },
  { value: "g", label: { fr: "Gramme (/ g)", en: "Gram (/ g)", ar: "غرام (/ غ)" } },
  { value: "L", label: { fr: "Litre (/ L)", en: "Liter (/ L)", ar: "لتر (/ ل)" } },
  { value: "ml", label: { fr: "Millilitre (/ ml)", en: "Milliliter (/ ml)", ar: "ملليلتر (/ مل)" } },
  { value: "pack", label: { fr: "Pack (/ pack)", en: "Pack (/ pack)", ar: "عبوة (/ حزمة)" } },
  { value: "boîte", label: { fr: "Boîte (/ boîte)", en: "Box (/ box)", ar: "علبة" } },
  { value: "coffret", label: { fr: "Coffret (/ coffret)", en: "Gift set (/ set)", ar: "مجموعة هدايا" } },
  { value: "paire", label: { fr: "Paire (/ paire)", en: "Pair (/ pair)", ar: "زوج" } },
  { value: "m", label: { fr: "Mètre (/ m)", en: "Meter (/ m)", ar: "متر (/ م)" } },
] as const;

/** Normalize raw shop_types from theme tokens into valid ShopTypeId[] */
export function normalizeShopTypes(raw: unknown): ShopTypeId[] {
  if (!Array.isArray(raw)) return ["fashion"];
  const valid = raw.filter((x): x is ShopTypeId => typeof x === "string" && x in SHOP_TYPES);
  return valid.length > 0 ? valid : ["fashion"];
}

/**
 * Merge suggested spec keys across all selected shop types (deduplicated).
 * E.g. ["fashion", "beauty"] -> Matière, Coupe, Contenance, Notes olfactives...
 */
export function getMergedSuggestedSpecs(shopTypes: ShopTypeId[], locale: string): string[] {
  const lang = locale === "ar" ? "ar" : locale === "en" ? "en" : "fr";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of normalizeShopTypes(shopTypes)) {
    for (const key of SHOP_TYPES[id].suggestedSpecs[lang]) {
      if (!seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
    }
  }
  return out;
}

/**
 * Merge variant preset groups across all selected shop types (deduplicated).
 */
export function getMergedVariantPresets(shopTypes: ShopTypeId[]): VariantPresetGroup[] {
  const seen = new Set<string>();
  const out: VariantPresetGroup[] = [];
  for (const id of normalizeShopTypes(shopTypes)) {
    for (const group of SHOP_TYPES[id].variantPresets) {
      if (!seen.has(group.id)) {
        seen.add(group.id);
        out.push(group);
      }
    }
  }
  return out;
}

/**
 * Determine card aspect ratio class from theme tokens / primary shop type.
 */
export function getCardAspectClass(cardAspect?: CardAspect | null, shopTypes?: ShopTypeId[]): string {
  const resolved = cardAspect ?? SHOP_TYPES[normalizeShopTypes(shopTypes)[0]].cardAspect;
  if (resolved === "square") return "aspect-square";
  if (resolved === "landscape") return "aspect-[4/3]";
  return "aspect-[4/5]";
}
