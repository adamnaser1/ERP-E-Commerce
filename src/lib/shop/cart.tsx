"use client";
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";

export type CartItem = { variantId: string; qty: number };
type Stored = { items: CartItem[]; promo: string };
type Ctx = {
  items: CartItem[]; count: number; ready: boolean; promo: string; lastAdded: number;
  add: (variantId: string, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  setPromo: (code: string) => void;
};
const CartContext = createContext<Ctx | null>(null);
const MAX_QTY = 99;
const EVENT = "shop-cart-change";

function parse(raw: string): Stored {
  try {
    const o = JSON.parse(raw || "{}");
    const list: CartItem[] = Array.isArray(o.items) ? o.items : [];
    return {
      items: list.filter((i) => typeof i?.variantId === "string" && Number.isInteger(i.qty) && i.qty > 0).slice(0, 50),
      promo: typeof o.promo === "string" ? o.promo.slice(0, 30) : "",
    };
  } catch { return { items: [], promo: "" }; }
}
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb); // other tabs
  window.addEventListener(EVENT, cb);     // this tab
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(EVENT, cb); };
};
const noopSubscribe = () => () => {};

/**
 * The cart lives in the visitor's browser only (variant ids + quantities); prices always come from the server.
 * localStorage is the single source of truth, read through useSyncExternalStore (no hydration mismatch).
 */
export function CartProvider({ tenantId, children }: { tenantId: string; children: React.ReactNode }) {
  const key = `cart:${tenantId}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } },
    () => "",
  );
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const stored = useMemo(() => parse(raw), [raw]);
  const [lastAdded, setLastAdded] = useState(0);

  // Always read the latest stored value inside actions, so quick successive clicks never lose an update.
  const mutate = useCallback((fn: (cur: Stored) => Stored) => {
    try {
      const next = fn(parse(localStorage.getItem(key) ?? ""));
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
    } catch { /* storage unavailable (private mode / quota): the cart simply doesn't persist */ }
  }, [key]);

  const value = useMemo<Ctx>(() => ({
    items: stored.items, promo: stored.promo, ready, lastAdded,
    count: stored.items.reduce((s, i) => s + i.qty, 0),
    add: (variantId, qty = 1) => {
      mutate((cur) => {
        const found = cur.items.find((i) => i.variantId === variantId);
        const items = found
          ? cur.items.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(MAX_QTY, i.qty + qty) } : i))
          : [...cur.items, { variantId, qty: Math.min(MAX_QTY, qty) }].slice(0, 50);
        return { ...cur, items };
      });
      setLastAdded(Date.now());
    },
    setQty: (variantId, qty) => mutate((cur) => ({ ...cur, items: cur.items.map((i) => (i.variantId === variantId ? { ...i, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : i)) })),
    remove: (variantId) => mutate((cur) => ({ ...cur, items: cur.items.filter((i) => i.variantId !== variantId) })),
    clear: () => mutate(() => ({ items: [], promo: "" })),
    setPromo: (code) => mutate((cur) => ({ ...cur, promo: code.trim().toUpperCase().slice(0, 30) })),
  }), [stored, ready, lastAdded, mutate]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): Ctx {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
