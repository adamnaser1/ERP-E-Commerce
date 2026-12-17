// Tunisian dinar: 3 decimals. Everything is stored as integer millimes (1 TND = 1000).

/** "12.5" | "12,500" | "12" -> 12500 | 12500 | 12000. Returns null if invalid. String-based: no float errors. */
export function parseMillimes(input: string): number | null {
  const s = input.trim().replace(/\s/g, "");
  if (!/^\d{1,9}([.,]\d{1,3})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(/[.,]/);
  return Number(whole) * 1000 + Number(frac.padEnd(3, "0"));
}

/** 12500 -> "12.500" (for form inputs) */
export function millimesToInput(m: number | null | undefined): string {
  if (m == null) return "";
  return `${Math.floor(m / 1000)}.${String(m % 1000).padStart(3, "0")}`;
}

export function formatMillimes(m: number, locale = "fr-TN", currency = "TND"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 3 }).format(m / 1000);
}
