"use client";
import { useTransition } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useAdminFeedback } from "@/components/admin/AdminFeedbackProvider";
import { deleteProductFromListAction } from "./actions";

export function DeleteProductButton({
  id,
  name,
  confirmText,
  label,
  onDone,
}: {
  id: string;
  name: string;
  confirmText: string;
  label: string;
  onDone?: () => void;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const { confirm, showLoading, showSuccess, showError } = useAdminFeedback();

  const handleDelete = async () => {
    const ok = await confirm({
      title: isAr ? `حذف "${name}"` : isEn ? `Delete "${name}"` : `Supprimer "${name}"`,
      message: confirmText,
      confirmLabel: label,
      danger: true,
    });
    if (!ok) return;

    showLoading(isAr ? "جاري الحذف…" : isEn ? "Deleting…" : "Suppression en cours…");
    start(async () => {
      const res = await deleteProductFromListAction(id);
      if (res.ok) {
        showSuccess(
          res.archived
            ? isAr
              ? "تمت أرشفة المنتج (مرتبط بطلبات سابقة)"
              : isEn
                ? "Product archived (linked to past orders)"
                : "Produit archivé (lié à d'anciennes commandes)"
            : isAr
              ? "تم حذف المنتج بنجاح"
              : isEn
                ? "Product deleted successfully"
                : "Produit supprimé avec succès"
        );
        onDone?.();
        router.refresh();
      } else {
        showError(res.error || "Erreur");
      }
    });
  };

  return (
    <button
      type="button"
      disabled={pending}
      onClick={handleDelete}
      title={label}
      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-100 hover:border-rose-300 active:scale-95 disabled:opacity-50"
    >
      {pending ? (
        <span className="size-3 rounded-full border-2 border-rose-600 border-t-transparent animate-spin" />
      ) : (
        <span>🗑️</span>
      )}
    </button>
  );
}
