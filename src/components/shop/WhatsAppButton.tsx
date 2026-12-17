"use client";

export function WhatsAppButton({
  shopName,
  phone = "25452145",
}: {
  shopName: string;
  phone?: string;
}) {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const href = `https://wa.me/216${cleanPhone}?text=Bonjour%20${encodeURIComponent(shopName)}%2C%20j'ai%20une%20question%20sur%20un%20produit.`;

  return (
    <aside aria-label="Support WhatsApp" className="fixed bottom-20 start-4 md:bottom-6 md:start-6 z-40">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="group flex items-center gap-2.5 rounded-full bg-neutral-900/95 border border-neutral-800 px-4 py-2.5 text-white shadow-xl backdrop-blur-md transition-all duration-300 hover:bg-black hover:scale-105 active:scale-95"
        title="Discuter sur WhatsApp"
      >
        <div className="relative flex size-4 items-center justify-center text-emerald-400">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24m4.52 11.64c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.98-.14.17-.29.19-.54.07-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43s-.56-1.34-.76-1.84c-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.84-.86 2.05s.88 2.38 1 2.54c.12.17 1.73 2.64 4.2 3.7.59.25 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.11-.23-.17-.48-.3" />
          </svg>
        </div>
        <span className="hidden sm:inline text-xs font-semibold tracking-wider uppercase text-neutral-200 group-hover:text-white">
          WhatsApp Direct
        </span>
      </a>
    </aside>
  );
}

