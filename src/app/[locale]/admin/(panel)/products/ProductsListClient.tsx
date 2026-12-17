"use client";
import { useEffect, useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { useAdminFeedback } from "@/components/admin/AdminFeedbackProvider";
import { bulkProductsAction } from "./actions";
import { DeleteProductButton } from "./DeleteProductButton";

export interface ProductListItem {
  id: string;
  slug: string;
  name: string;
  status: "draft" | "active" | "archived";
  statusLabel: string;
  image: string | null;
  variantsCount: number;
  stock: number;
  minPrice: number | null;
  maxPrice: number | null;
  avgCost: number;
  marginPct: number | null;
}

export function ProductsListClient({
  items,
  currency,
  labels,
}: {
  items: ProductListItem[];
  currency: string;
  labels: {
    availableItems: string;
    empty: string;
    newBtn: string;
    stock: string;
    edit: string;
    delete: string;
    confirmDelete: string;
  };
}) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const router = useRouter();
  const [visibleItems, setVisibleItems] = useState<ProductListItem[]>(items);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const { confirm, showLoading, showSuccess, showError } = useAdminFeedback();

  useEffect(() => {
    setVisibleItems(items);
  }, [items]);

  const allSelected = visibleItems.length > 0 && selected.length === visibleItems.length;

  const toggleAll = () => {
    setSelected(allSelected ? [] : visibleItems.map((p) => p.id));
  };

  const toggleOne = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const runBulk = async (op: "delete" | "activate" | "draft") => {
    if (selected.length === 0 || pending) return;
    const count = selected.length;

    const titles = {
      delete: isAr
        ? `حذف ${count} منتجات؟`
        : isEn
          ? `Delete ${count} products?`
          : `Supprimer ${count} produit(s) ?`,
      activate: isAr
        ? `تفعيل ${count} منتجات؟`
        : isEn
          ? `Activate ${count} products?`
          : `Activer ${count} produit(s) ?`,
      draft: isAr
        ? `تحويل ${count} إلى مسودة؟`
        : isEn
          ? `Set ${count} to draft?`
          : `Passer ${count} produit(s) en brouillon ?`,
    };

    const messages = {
      delete: isAr
        ? "سيتم حذف المنتجات المحددة (أو أرشفتها إذا كانت مرتبطة بطلبات سابقة)."
        : isEn
          ? "Selected products will be permanently deleted (or archived if linked to past orders)."
          : "Les produits sélectionnés seront supprimés définitivement (ou archivés s'ils ont un historique de commandes).",
      activate: isAr
        ? "ستصبح هذه المنتجات مرئية فوراً في المتجر."
        : isEn
          ? "Selected products will become visible to shoppers immediately."
          : "Ces articles deviendront immédiatement visibles sur la boutique.",
      draft: isAr
        ? "سيتم إخفاء هذه المنتجات مؤقتاً عن الزبائن."
        : isEn
          ? "Selected products will be hidden from the storefront."
          : "Ces articles seront masqués de la boutique en ligne.",
    };

    const ok = await confirm({
      title: titles[op],
      message: messages[op],
      danger: op === "delete",
    });
    if (!ok) return;

    showLoading(
      isAr ? "جاري تنفيذ العملية…" : isEn ? "Applying bulk action…" : "Opération en cours…"
    );

    start(async () => {
      const targetIds = [...selected];
      const res = await bulkProductsAction(targetIds, op);
      if (res.ok) {
        if (op === "delete") {
          setVisibleItems((prev) => prev.filter((item) => !targetIds.includes(item.id)));
        } else {
          const nextStatus = op === "activate" ? "active" : "draft";
          setVisibleItems((prev) =>
            prev.map((item) =>
              targetIds.includes(item.id)
                ? { ...item, status: nextStatus, statusLabel: nextStatus }
                : item
            )
          );
        }
        setSelected([]);
        showSuccess(
          isAr
            ? "تم تنفيذ العملية بنجاح!"
            : isEn
              ? "Bulk operation completed!"
              : "Opération appliquée avec succès !"
        );
        router.refresh();
      } else {
        showError(res.error || "Erreur");
      }
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
      {/* Top Bar with Select-All + Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 bg-slate-50/50">
        <div className="flex items-center gap-3">
          {visibleItems.length > 0 && (
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              aria-label="Tout sélectionner"
              className="size-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
            />
          )}
          <h2 className="text-sm font-bold text-slate-900">{labels.availableItems}</h2>
          <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-bold text-slate-700">
            {visibleItems.length}
          </span>
        </div>

        {selected.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 animate-fade-in">
            <span className="rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold text-white">
              {selected.length} {isAr ? "محدد" : isEn ? "selected" : "sélectionné(s)"}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() => runBulk("activate")}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition active:scale-95"
            >
              🟢 {isAr ? "تفعيل" : isEn ? "Activate" : "Activer"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => runBulk("draft")}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition active:scale-95"
            >
              📝 {isAr ? "مسودة" : isEn ? "Draft" : "Brouillon"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => runBulk("delete")}
              className="rounded-xl border border-rose-200 bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 transition active:scale-95"
            >
              🗑️ {isAr ? "حذف المحدد" : isEn ? "Delete selected" : "Supprimer"}
            </button>
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-400">
            {isAr ? "اختر عدة منتجات للإجراءات الجماعية" : isEn ? "Check items for bulk actions" : "Cochez pour actions groupées"}
          </div>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center text-2xl mb-3">
            📦
          </div>
          <p className="text-sm font-bold text-slate-700">{labels.empty}</p>
          <Link
            href="/admin/products/new"
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
          >
            + {labels.newBtn}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visibleItems.map((p) => {
            const isLowStock = p.stock <= 5 && p.stock > 0;
            const isOutOfStock = p.stock === 0;
            const isChecked = selected.includes(p.id);

            return (
              <li
                key={p.id}
                className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:px-6 transition ${
                  isChecked ? "bg-primary/5" : "hover:bg-slate-50/80"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleOne(p.id)}
                    aria-label={p.name}
                    className="size-4 shrink-0 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                  />

                  <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-2xs">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt=""
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-110"
                      />
                    ) : (
                      <div className="grid size-full place-items-center text-xs font-bold text-slate-400 uppercase">
                        {p.name.slice(0, 2)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="truncate font-heading text-sm font-bold text-slate-900 hover:text-primary transition-colors"
                      >
                        {p.name}
                      </Link>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      {p.minPrice !== null && (
                        <span className="font-semibold text-slate-900">
                          {formatMillimes(p.minPrice, locale, currency)}
                          {p.maxPrice !== null &&
                            p.maxPrice > p.minPrice &&
                            ` - ${formatMillimes(p.maxPrice, locale, currency)}`}
                        </span>
                      )}
                      <span>•</span>
                      <span>
                        {p.variantsCount}{" "}
                        {isAr ? "متغيرات" : isEn ? "variant(s)" : "variante(s)"}
                      </span>
                      {p.avgCost > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-slate-500">
                            {isAr ? "التكلفة:" : isEn ? "Cost:" : "Coût:"}{" "}
                            <strong className="text-slate-700">
                              {formatMillimes(p.avgCost, locale, currency)}
                            </strong>
                            {p.marginPct !== null && (
                              <span
                                className={
                                  p.marginPct < 15
                                    ? "text-amber-600 font-bold ms-1"
                                    : "text-emerald-600 font-bold ms-1"
                                }
                              >
                                ({p.marginPct}%)
                              </span>
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t border-slate-100 sm:border-0">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isOutOfStock
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : isLowStock
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOutOfStock
                          ? "bg-rose-500"
                          : isLowStock
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                    />
                    <span>
                      {labels.stock}: {p.stock}
                    </span>
                  </span>

                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                      p.status === "active"
                        ? "bg-slate-100 text-slate-700 font-bold"
                        : p.status === "draft"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {p.statusLabel}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100 hover:border-slate-300 active:scale-95"
                    >
                      {labels.edit}
                    </Link>

                    {p.slug && p.status === "active" && (
                      <Link
                        href={`/products/${p.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-slate-700 shadow-2xs transition hover:bg-slate-100"
                        title="Voir sur la boutique"
                      >
                        ↗
                      </Link>
                    )}

                    <DeleteProductButton
                      id={p.id}
                      name={p.name}
                      confirmText={labels.confirmDelete}
                      label={labels.delete}
                      onDone={() => {
                        setVisibleItems((prev) => prev.filter((item) => item.id !== p.id));
                        setSelected((prev) => prev.filter((id) => id !== p.id));
                      }}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
