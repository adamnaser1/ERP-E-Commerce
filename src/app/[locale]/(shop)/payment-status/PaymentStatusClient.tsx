"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter, Link } from "@/i18n/navigation";

type Status = "processing" | "paid" | "failed";

export function PaymentStatusClient({
  orderId,
  provider,
  initialFailed,
}: {
  orderId: string | null;
  provider: string | null;
  initialFailed: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>(initialFailed ? "failed" : "processing");
  const [orderNumber, setOrderNumber] = useState<number | null>(null);
  const attemptsRef = useRef(0);

  useEffect(() => {
    if (!orderId || status !== "processing") return;

    let timer: NodeJS.Timeout;

    const check = async () => {
      try {
        const res = await fetch(`/api/payments/status?orderId=${orderId}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          paymentStatus?: string;
          orderNumber?: number;
        };

        if (data.orderNumber) setOrderNumber(data.orderNumber);

        if (data.paymentStatus === "paid") {
          setStatus("paid");
          setTimeout(() => {
            router.push(`/order/${orderId}`);
          }, 1500);
          return;
        }

        if (data.paymentStatus === "failed") {
          setStatus("failed");
          return;
        }

        attemptsRef.current += 1;
        if (attemptsRef.current >= 40) {
          // 40 * 3s = 2 minutes timeout
          setStatus("failed");
          return;
        }

        timer = setTimeout(check, 3000);
      } catch (e) {
        console.error("Status polling failed:", e);
        timer = setTimeout(check, 3000);
      }
    };

    check();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [orderId, status, router]);

  const providerLabel =
    provider === "konnect"
      ? "Konnect"
      : provider === "flouci"
        ? "Flouci"
        : provider === "paymee"
          ? "Paymee"
          : "Paiement en ligne";

  if (status === "paid") {
    return (
      <div className="flex flex-col items-center gap-5 animate-fade-in text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-neutral-900 text-white shadow-sm">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900">
          Paiement confirmé
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-sm leading-relaxed">
          Votre transaction a été validée avec succès via {providerLabel}.
          Redirection vers le reçu de commande…
        </p>
        <Link
          href={`/order/${orderId}`}
          className="rounded-xl bg-black px-7 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-xs hover:bg-neutral-800 transition"
        >
          Voir ma commande →
        </Link>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="flex flex-col items-center gap-5 animate-fade-in text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-900 border border-neutral-200">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900">
          Paiement non abouti
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-sm leading-relaxed">
          La transaction via {providerLabel} n&apos;a pas pu être finalisée ou a été annulée.
          Aucun montant n&apos;a été débité.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 mt-2">
          <Link
            href="/checkout"
            className="rounded-xl bg-black px-6 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-xs hover:bg-neutral-800 transition"
          >
            ← Réessayer la commande
          </Link>
          <Link
            href="/products"
            className="rounded-xl border border-neutral-200 bg-white px-6 py-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition"
          >
            Retourner au catalogue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 animate-fade-in text-center">
      <div className="relative flex size-20 items-center justify-center rounded-full bg-neutral-100 p-4">
        <div className="size-12 rounded-full border-2 border-neutral-200 border-t-black animate-spin" />
      </div>
      <div className="space-y-1">
        <h1 className="font-heading text-xl sm:text-2xl font-bold text-slate-900">
          Vérification de votre paiement…
        </h1>
        {orderNumber && (
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Commande #{orderNumber}
          </p>
        )}
      </div>
      <p className="text-xs sm:text-sm text-neutral-600 max-w-sm leading-relaxed">
        Veuillez patienter quelques instants pendant que {providerLabel} confirme la transaction avec notre serveur.
      </p>
      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-[11px] text-neutral-500 max-w-sm leading-relaxed">
        Ne quittez pas cette page, la confirmation se fera automatiquement dès réception du signal bancaire.
      </div>
    </div>
  );
}

