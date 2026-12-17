// Date helpers for fiscal reports. Tunisia is UTC+1 all year (no daylight saving).
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function tunisToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" }); // YYYY-MM-DD
}

export function parseRange(from?: string | null, to?: string | null): { from: string; to: string } | null {
  const today = tunisToday();
  const f = from || `${today.slice(0, 8)}01`; // default: 1st of the current month
  const t = to || today;
  if (!ISO.test(f) || !ISO.test(t) || f > t) return null;
  const days = (Date.parse(t) - Date.parse(f)) / 86_400_000;
  return days > 366 ? null : { from: f, to: t };
}

export const dayStart = (d: string) => `${d}T00:00:00+01:00`;
export const dayEnd = (d: string) => `${d}T23:59:59.999+01:00`;

/** Stops spreadsheet formula injection: a product/customer name like "=HYPERLINK(...)" stays plain text. */
export function safeCell(v: string | null | undefined): string {
  const s = v ?? "";
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
