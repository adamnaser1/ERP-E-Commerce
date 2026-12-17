// Per-client theming. Tokens live in tenant_themes.tokens (jsonb) and are validated with
// an allowlist, so a tenant can never inject arbitrary CSS.
import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color");

export const FONTS = ["Inter", "Poppins", "Montserrat", "Playfair Display", "Cairo", "Tajawal"] as const;
const ARABIC_FONTS = new Set<string>(["Cairo", "Tajawal"]);

export const slideSchema = z.object({
  id: z.union([z.string(), z.number()]),
  badge: z.string().default("Collection 2026"),
  badgeColor: z.string().default("bg-amber-500/10 text-amber-400 border-amber-500/20"),
  title: z.string(),
  subtitle: z.string().default(""),
  ctaText: z.string().default("Découvrir la collection"),
  ctaLink: z.string().default("/products"),
  secondaryText: z.string().optional().default(""),
  secondaryLink: z.string().optional().default(""),
  imageUrl: z.string().optional().default(""),
  bgGradient: z.string().default("from-slate-950 via-slate-900 to-stone-950"),
  tag: z.string().default("Édition Limitée"),
});
export type CustomSlide = z.infer<typeof slideSchema>;

export const themeSchema = z.object({
  colors: z.object({
    primary: hex, secondary: hex, accent: hex, background: hex, surface: hex, text: hex,
  }),
  fonts: z.object({ heading: z.enum(FONTS), body: z.enum(FONTS) }),
  radius: z.enum(["none", "sm", "md", "lg", "full"]),
  motion: z.enum(["none", "subtle", "rich"]),
  effects3d: z.boolean(),
  shopTypes: z.array(z.string()).optional(),
  cardAspect: z.enum(["portrait", "square", "landscape"]).optional(),
  slides: z.array(slideSchema).optional(),
  ticker: z.array(z.string()).optional(),
});
export type ThemeTokens = z.infer<typeof themeSchema>;

export const defaultTheme: ThemeTokens = {
  colors: {
    primary: "#1F3A5F", secondary: "#E8DCC8", accent: "#C8553D",
    background: "#FFFFFF", surface: "#F6F4F0", text: "#1A1A1A",
  },
  fonts: { heading: "Playfair Display", body: "Inter" },
  radius: "md",
  motion: "subtle",
  effects3d: false,
  shopTypes: ["fashion"],
  cardAspect: "portrait",
  slides: [],
  ticker: [],
};

// ---------- Contrast helpers ----------
function luminance(h: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
export function readableOn(bg: string): string {
  return contrastRatio(bg, "#FFFFFF") >= contrastRatio(bg, "#111111") ? "#FFFFFF" : "#111111";
}
export function themeWarnings(t: ThemeTokens): string[] {
  const out: string[] = [];
  if (contrastRatio(t.colors.text, t.colors.background) < 4.5) out.push("Text/background contrast is too low.");
  return out;
}

// ---------- Tokens -> CSS variables (prefixed --t-, mapped to Tailwind in globals.css) ----------
const RADIUS = { none: "0px", sm: "4px", md: "10px", lg: "18px", full: "9999px" } as const;
const MOTION = { none: "0", subtle: "1", rich: "2" } as const;
const fontVar = (name: string) => `var(--font-${name.toLowerCase().replace(/\s+/g, "-")})`;

export function themeToCssVars(raw: unknown, locale?: string): Record<string, string> {
  const parsed = themeSchema.safeParse(raw);
  const t = parsed.success ? parsed.data : defaultTheme; // invalid/missing => safe default
  const c = t.colors;

  // Arabic pages: if the chosen font has no Arabic glyphs, fall back to Cairo.
  const pick = (f: string) => (locale === "ar" && !ARABIC_FONTS.has(f) ? "Cairo" : f);

  return {
    "--t-primary": c.primary,
    "--t-on-primary": readableOn(c.primary),
    "--t-secondary": c.secondary,
    "--t-accent": c.accent,
    "--t-on-accent": readableOn(c.accent),
    "--t-background": c.background,
    "--t-surface": c.surface,
    "--t-text": c.text,
    "--t-font-heading": `${fontVar(pick(t.fonts.heading))}, system-ui, sans-serif`,
    "--t-font-body": `${fontVar(pick(t.fonts.body))}, system-ui, sans-serif`,
    "--t-radius": RADIUS[t.radius],
    "--t-motion": MOTION[t.motion],
  };
}

/** What the storefront needs to know about animation / 3D / colors (for client components). */
export type ThemeFx = { motion: "none" | "subtle" | "rich"; effects3d: boolean; primary: string; accent: string; secondary: string };
export function getThemeFx(raw: unknown): ThemeFx {
  const parsed = themeSchema.safeParse(raw);
  const t = parsed.success ? parsed.data : defaultTheme;
  return { motion: t.motion, effects3d: t.effects3d, primary: t.colors.primary, accent: t.colors.accent, secondary: t.colors.secondary };
}
