"use client";
import { Link } from "@/i18n/navigation";

export function ShopFooter({
  shopName,
  paymentText,
  phone = "+216 25 452 145",
}: {
  shopName: string;
  paymentText: string;
  phone?: string;
}) {
  return (
    <footer className="mt-24 border-t border-black/[0.08] bg-white">
      {/* Upper Guarantees Strip - Haute Couture Minimalist */}
      <div className="border-b border-black/[0.06] py-10 sm:py-12 bg-slate-50/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="flex flex-col items-center md:items-start text-center md:text-start gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-black text-white shadow-2xs">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <rect x="1" y="3" width="15" height="13" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
            </div>
            <div>
              <p className="font-heading text-xs font-bold text-black uppercase tracking-wider">
                Livraison Express
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Partout en Tunisie en 2 à 5 jours</p>
            </div>
          </div>

          <div className="flex flex-col items-center md:items-start text-center md:text-start gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-black text-white shadow-2xs">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </div>
            <div>
              <p className="font-heading text-xs font-bold text-black uppercase tracking-wider">
                Paiement Sécurisé
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">En ligne (Konnect, Flouci, Paymee) ou à la livraison</p>
            </div>
          </div>

          <div className="flex flex-col items-center md:items-start text-center md:text-start gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-black text-white shadow-2xs">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div>
              <p className="font-heading text-xs font-bold text-black uppercase tracking-wider">
                Qualité Certifiée
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Pièces soignées & échange sous 14 jours</p>
            </div>
          </div>

          <div className="flex flex-col items-center md:items-start text-center md:text-start gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-black text-white shadow-2xs">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <p className="font-heading text-xs font-bold text-black uppercase tracking-wider">
                Service Client 7j/7
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Assistance dédiée par WhatsApp et téléphone</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Col */}
          <div className="md:col-span-1 space-y-4">
            <span className="font-heading text-xl font-black tracking-[0.22em] uppercase text-black block">
              {shopName}
            </span>
            <p className="text-xs text-slate-500 leading-relaxed">
              Maison de mode et prêt-à-porter en ligne. Des pièces raffinées confectionnées pour votre style au quotidien.
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Service commandes disponible
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-3.5">
            <p className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-black">
              Collections
            </p>
            <ul className="space-y-2.5 text-xs text-slate-600">
              <li>
                <Link href="/" className="transition hover:text-black">
                  Accueil
                </Link>
              </li>
              <li>
                <Link href="/products?category=femme" className="transition hover:text-black">
                  Femme
                </Link>
              </li>
              <li>
                <Link href="/products?category=men" className="transition hover:text-black">
                  Homme
                </Link>
              </li>
              <li>
                <Link href="/products" className="transition hover:text-black">
                  Tous les articles
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Privileges */}
          <div className="space-y-3.5">
            <p className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-black">
              Espace Client
            </p>
            <ul className="space-y-2.5 text-xs text-slate-600">
              <li>
                <Link href="/order-tracking" className="font-semibold text-black hover:underline flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-black" />
                  <span>Suivre ma commande</span>
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition hover:text-black">
                  Connexion / Créer un compte
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition hover:text-black">
                  Privilège Membre (−5% automatique)
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="transition hover:text-black">
                  Validation de commande
                </Link>
              </li>
              <li>
                <Link href="/admin" className="text-slate-400 transition hover:text-slate-700">
                  Administration
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div className="space-y-3.5">
            <p className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-black">
              Contact & Support
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Une question sur une taille ou votre livraison ? Notre équipe vous répond immédiatement.
            </p>
            <div className="pt-1">
              <a
                href={`https://wa.me/216${phone.replace(/[^0-9]/g, "")}?text=Bonjour%20${encodeURIComponent(shopName)}%2C%20je%20souhaite%20des%20renseignements.`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xs transition hover:bg-slate-800 active:scale-95"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>WhatsApp Support</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright */}
      <div className="border-t border-black/[0.06] bg-slate-50/70 py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-8 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {shopName}. Tous droits réservés.</p>
          <div className="flex items-center gap-3">
            <span>{paymentText}</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">Tunisie</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
