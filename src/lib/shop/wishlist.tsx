"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getOrCreateSessionId } from "@/components/shop/AnalyticsTracker";

interface WishlistContextValue {
  productIds: string[];
  count: number;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => Promise<{ wishlisted: boolean; likesCount?: number } | null>;
}

const WishlistContext = createContext<WishlistContextValue>({
  productIds: [],
  count: 0,
  isWishlisted: () => false,
  toggleWishlist: async () => null,
});

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [productIds, setProductIds] = useState<string[]>([]);

  useEffect(() => {
    const sid = getOrCreateSessionId();
    fetch(`/api/shop/wishlist?sessionId=${encodeURIComponent(sid)}`)
      .then((r) => (r.ok ? r.json() : { productIds: [] }))
      .then((d) => {
        if (Array.isArray(d.productIds)) {
          setProductIds(d.productIds);
        }
      })
      .catch(() => {});
  }, []);

  const isWishlisted = useCallback(
    (productId: string) => productIds.includes(productId),
    [productIds]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const sid = getOrCreateSessionId();
      const wasLiked = productIds.includes(productId);

      // Optimistic update
      setProductIds((prev) =>
        wasLiked ? prev.filter((id) => id !== productId) : [...prev, productId]
      );

      try {
        const res = await fetch("/api/shop/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, sessionId: sid }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          // Rollback
          setProductIds((prev) =>
            wasLiked ? [...prev, productId] : prev.filter((id) => id !== productId)
          );
          return null;
        }
        return { wishlisted: data.wishlisted, likesCount: data.likesCount };
      } catch {
        setProductIds((prev) =>
          wasLiked ? [...prev, productId] : prev.filter((id) => id !== productId)
        );
        return null;
      }
    },
    [productIds]
  );

  return (
    <WishlistContext.Provider
      value={{
        productIds,
        count: productIds.length,
        isWishlisted,
        toggleWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}

