"use client";
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-theme bg-primary px-5 py-2 text-sm text-on-primary print:hidden">
      {label}
    </button>
  );
}
