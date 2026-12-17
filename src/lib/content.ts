/** Pick a translated value from {"fr": "...", "ar": "..."} with fallbacks. */
export function pickLocalized(obj: unknown, locale: string, fallbackLocale?: string): string {
  if (!obj || typeof obj !== "object") return "";
  const o = obj as Record<string, string>;
  return o[locale] || (fallbackLocale && o[fallbackLocale]) || Object.values(o).find(Boolean) || "";
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
