"use client";
import { Link } from "@/i18n/navigation";
import { useWishlist } from "@/lib/shop/wishlist";
import { ProductCard } from "@/components/shop/ProductCard";
import type { ProductCardData } from "@/lib/shop/types";

export function WishlistClient({
  products,
  locale,
  currency,
  tenantId,
}: {
  products: ProductCardData[];
  locale: string;
  currency: string;
  tenantId: string;
}) {
  const { productIds } = useWishlist();
  const likedProducts = products.filter((p) => productIds.includes(p.id));

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-rose-500">
            ♥ Coups de cœur
          </span>
          <h1 className="font-heading text-3xl font-extrabold text-slate-950 mt-1">
            Mes Favoris ({likedProducts.length})
          </h1>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 transition"
        >
          ← Continuer mes achats
        </Link>
      </div>

      {likedProducts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-2xl text-rose-500">
            ♡
          </div>
          <h2 className="font-heading text-lg font-bold text-slate-900">
            Votre liste de favoris est vide
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Cliquez sur le cœur sur n'importe quel article de la boutique pour le retrouver facilement ici.
          </p>
          <Link
            href="/products"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-xs font-bold text-white hover:bg-black transition"
          >
            Découvrir le catalogue →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 sm:gap-6">
          {likedProducts.map((p, idx) => (
            <ProductCard
              key={p.id}
              p={p}
              locale={locale}
              currency={currency}
              index={idx}
              tenantId={tenantId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

