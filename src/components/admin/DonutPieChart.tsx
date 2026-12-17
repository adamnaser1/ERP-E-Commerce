"use client";
import { useState } from "react";

export interface PieSlice {
  label: string;
  value: number;
  percentage: number;
  color: string;
}

export function DonutPieChart({
  title,
  icon,
  slices,
  centerLabel,
  emptyText,
}: {
  title: string;
  icon: string;
  slices: PieSlice[];
  centerLabel: string;
  emptyText: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const total = slices.reduce((s, x) => s + x.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  let cumulativePct = 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4 transition-all hover:shadow-md">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-xs sm:text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
          <span>{icon}</span>
          <span>{title}</span>
        </h3>
      </div>

      {total === 0 || slices.length === 0 ? (
        <p className="text-xs text-slate-400 py-8 text-center">{emptyText}</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Interactive SVG Donut */}
          <div className="relative size-36 shrink-0">
            <svg viewBox="0 0 140 140" className="size-full -rotate-90">
              {slices.map((slice, i) => {
                const pct = slice.value / total;
                const dashLen = pct * circumference;
                const dashOffset = -cumulativePct * circumference;
                cumulativePct += pct;
                const isHovered = hoveredIdx === i;

                return (
                  <circle
                    key={slice.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="transparent"
                    stroke={slice.color}
                    strokeWidth={isHovered ? 22 : 18}
                    strokeDasharray={`${dashLen} ${circumference - dashLen}`}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300 cursor-pointer"
                    style={{
                      opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1,
                    }}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-heading text-lg font-extrabold text-slate-950">
                {hoveredIdx !== null ? `${slices[hoveredIdx].percentage}%` : total}
              </span>
              <span className="text-[10px] font-semibold text-slate-500 max-w-[72px] truncate">
                {hoveredIdx !== null ? slices[hoveredIdx].label : centerLabel}
              </span>
            </div>
          </div>

          {/* Legend */}
          <div className="flex-1 w-full space-y-2">
            {slices.map((slice, i) => (
              <div
                key={slice.label}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition cursor-pointer ${
                  hoveredIdx === i ? "bg-slate-100" : ""
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="size-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="font-semibold text-slate-700 truncate">{slice.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-400 text-[11px]">({slice.value})</span>
                  <span className="font-extrabold text-slate-950">{slice.percentage}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
