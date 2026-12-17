const STYLES: Record<string, { pill: string; dot: string }> = {
  pending: { pill: "bg-amber-50 text-amber-800 border-amber-200/80", dot: "bg-amber-500" },
  confirmed: { pill: "bg-blue-50 text-blue-700 border-blue-200/80", dot: "bg-blue-500" },
  shipped: { pill: "bg-purple-50 text-purple-700 border-purple-200/80", dot: "bg-purple-500" },
  delivered: { pill: "bg-emerald-50 text-emerald-700 border-emerald-200/80", dot: "bg-emerald-500" },
  cancelled: { pill: "bg-rose-50 text-rose-700 border-rose-200/80", dot: "bg-rose-500" },
  returned: { pill: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500" },
  paid: { pill: "bg-emerald-50 text-emerald-700 border-emerald-200/80", dot: "bg-emerald-500" },
  unpaid: { pill: "bg-amber-50 text-amber-800 border-amber-200/80", dot: "bg-amber-500" },
  refunded: { pill: "bg-rose-50 text-rose-700 border-rose-200/80", dot: "bg-rose-500" },
  failed: { pill: "bg-rose-50 text-rose-700 border-rose-200/80", dot: "bg-rose-500" },
};

export function StatusBadge({ value, label }: { value: string; label: string }) {
  const s = STYLES[value] ?? { pill: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-400" };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${s.pill}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      <span>{label}</span>
    </span>
  );
}
