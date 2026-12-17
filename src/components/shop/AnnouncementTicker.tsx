"use client";

export function AnnouncementTicker({
  memberDiscount = 5,
  customMessages,
}: {
  memberDiscount?: number;
  customMessages?: string[];
}) {
  const defaultAnnouncements = [
    "LIVRAISON OFFERTE DÈS 300 TND D'ACHAT EN TUNISIE",
    "NOUVELLE COLLECTION DISPONIBLE",
    memberDiscount > 0 ? `REMISE IMMÉDIATE DE −${memberDiscount}% POUR LES MEMBRES CONNECTÉS` : null,
    "PAIEMENT EN LIGNE SÉCURISÉ OU À LA LIVRAISON",
    "EXPÉDITION EXPRESS SOUS 24H À 48H",
    "ÉCHANGE FACILE SOUS 14 JOURS",
  ].filter(Boolean) as string[];

  const announcements =
    customMessages && customMessages.length > 0 ? customMessages : defaultAnnouncements;

  return (
    <div className="relative overflow-hidden bg-black py-2.5 text-[10px] sm:text-[11px] font-medium tracking-widest uppercase text-white/90 border-b border-white/10 select-none">
      <div className="flex w-max animate-ticker items-center gap-12 whitespace-nowrap">
        {[...announcements, ...announcements].map((text, i) => (
          <div key={i} className="flex items-center gap-6">
            <span>{text}</span>
            <span className="text-white/40 text-[8px]">✦</span>
          </div>
        ))}
      </div>
    </div>
  );
}
