"use client";
import { useCallback, useEffect, useState } from "react";
import { quoteAction } from "@/app/[locale]/(shop)/actions";
import { useCart } from "./cart";
import type { Quote } from "./types";

/**
 * Exact totals from the server for the current cart + promo code (debounced).
 * `loading`/`failed` are DERIVED from which request the stored answer belongs to,
 * so stale answers can never overwrite newer ones.
 */
export function useQuote(governorate?: string, loyaltyPoints?: number) {
  const { items, ready, promo } = useCart();
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ key: string; quote: Quote | null; failed: boolean } | null>(null);
  const reqKey = JSON.stringify([items, promo, governorate, loyaltyPoints ?? 0, nonce]);

  useEffect(() => {
    if (!ready || items.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const r = await quoteAction({
        items,
        promoCode: promo || undefined,
        governorate: governorate || undefined,
        loyaltyPoints: loyaltyPoints || 0,
      });
      if (!cancelled) setRes({ key: reqKey, quote: r.ok ? r.quote : null, failed: !r.ok });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [ready, items, promo, governorate, loyaltyPoints, reqKey]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const hasItems = items.length > 0;
  return {
    quote: hasItems ? (res?.quote ?? null) : null, // keep showing the previous answer while a new one loads
    loading: hasItems && res?.key !== reqKey,
    failed: hasItems && res?.key === reqKey && res.failed,
    refresh,
  };
}
