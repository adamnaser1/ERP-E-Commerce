import "server-only";
import { requirePlatformAdmin } from "@/lib/platform/session";
import { Link } from "@/i18n/navigation";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin(); // throws/redirects if not a platform admin with aal2
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      {/* Platform console nav */}
      <nav className="border-b border-neutral-800 bg-neutral-900 px-6 py-3 flex items-center gap-6">
        <span className="font-heading text-sm font-bold tracking-widest uppercase text-amber-400">
          Platform Console
        </span>
        <div className="flex items-center gap-4 text-xs text-neutral-400">
          <Link href="/platform" className="hover:text-white transition-colors">Boutiques</Link>
          <Link href="/platform/new" className="hover:text-white transition-colors">+ Nouvelle boutique</Link>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <Link href="/admin" className="text-xs text-neutral-400 hover:text-white transition-colors">
            Panneau Boutique
          </Link>
          <span className="text-xs text-neutral-500">admin@admin.com</span>
        </div>
      </nav>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

