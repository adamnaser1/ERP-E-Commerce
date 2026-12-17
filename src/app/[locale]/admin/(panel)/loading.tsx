export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse pb-10">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-xl bg-slate-200/80" />
          <div className="h-3.5 w-80 rounded-lg bg-slate-100" />
        </div>
        <div className="h-9 w-36 rounded-xl bg-slate-200/70" />
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3">
            <div className="h-3 w-24 rounded bg-slate-200/80" />
            <div className="h-7 w-32 rounded-lg bg-slate-200" />
            <div className="h-3 w-20 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Main Content Skeleton */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 space-y-4">
        <div className="h-4 w-44 rounded bg-slate-200/80" />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 w-full rounded-xl bg-slate-100/90" />
          ))}
        </div>
      </div>
    </div>
  );
}
