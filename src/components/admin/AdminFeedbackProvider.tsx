"use client";
import React, { createContext, useCallback, useContext, useState } from "react";
import { useLocale } from "next-intl";

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastState {
  id: number;
  type: "loading" | "success" | "error";
  text: string;
}

interface AdminFeedbackContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  showLoading: (text: string) => void;
  showSuccess: (text: string) => void;
  showError: (text: string) => void;
  hideToast: () => void;
}

const AdminFeedbackContext = createContext<AdminFeedbackContextValue>({
  confirm: async () => false,
  showLoading: () => {},
  showSuccess: () => {},
  showError: () => {},
  hideToast: () => {},
});

export function AdminFeedbackProvider({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";

  const [confirmState, setConfirmState] = useState<{
    opts: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ opts, resolve });
    });
  }, []);

  const handleConfirmChoice = (choice: boolean) => {
    if (confirmState) {
      confirmState.resolve(choice);
      setConfirmState(null);
    }
  };

  const showLoading = useCallback((text: string) => {
    setToast({ id: Date.now(), type: "loading", text });
  }, []);

  const showSuccess = useCallback((text: string) => {
    const id = Date.now();
    setToast({ id, type: "success", text });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3200);
  }, []);

  const showError = useCallback((text: string) => {
    const id = Date.now();
    setToast({ id, type: "error", text });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 4500);
  }, []);

  const hideToast = useCallback(() => setToast(null), []);

  const defaultConfirm = isAr ? "تأكيد" : isEn ? "Confirm" : "Confirmer";
  const defaultCancel = isAr ? "إلغاء" : isEn ? "Cancel" : "Annuler";

  return (
    <AdminFeedbackContext.Provider
      value={{ confirm, showLoading, showSuccess, showError, hideToast }}
    >
      {children}

      {/* Animated Confirmation Modal Popup */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs animate-fade-in"
          dir={isAr ? "rtl" : "ltr"}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 animate-fade-in">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex size-11 shrink-0 items-center justify-center rounded-2xl text-xl ${
                  confirmState.opts.danger
                    ? "bg-rose-100 text-rose-600"
                    : "bg-amber-100 text-amber-600"
                }`}
              >
                {confirmState.opts.danger ? "🗑️" : "⚠️"}
              </div>
              <div className="space-y-1">
                <h3 className="font-heading text-base font-extrabold text-slate-950">
                  {confirmState.opts.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  {confirmState.opts.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition"
              >
                {confirmState.opts.cancelLabel || defaultCancel}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm active:scale-95 transition ${
                  confirmState.opts.danger
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-slate-950 hover:bg-black"
                }`}
              >
                {confirmState.opts.confirmLabel || defaultConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Animated Floating Loading / Success / Error Toast */}
      {toast && (
        <div
          className="fixed bottom-6 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-[130] animate-fade-in"
          dir={isAr ? "rtl" : "ltr"}
          role="status"
        >
          <div
            className={`flex items-center gap-3 rounded-2xl px-5 py-3 text-xs font-bold shadow-2xl border backdrop-blur-md ${
              toast.type === "loading"
                ? "bg-slate-950/95 text-white border-slate-800"
                : toast.type === "success"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-rose-600 text-white border-rose-500"
            }`}
          >
            {toast.type === "loading" && (
              <span className="size-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
            )}
            {toast.type === "success" && <span className="text-sm">✅</span>}
            {toast.type === "error" && <span className="text-sm">⚠️</span>}
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </AdminFeedbackContext.Provider>
  );
}

export function useAdminFeedback() {
  return useContext(AdminFeedbackContext);
}
