import { getTenant } from "@/lib/tenant";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const tenant = await getTenant();
  const shopName = tenant?.name ?? "Shop";
  const logoUrl = tenant?.theme?.logo_url ?? null;
  const locales = tenant?.locales ?? ["fr", "ar", "en"];

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-100 px-4 py-10">
      {/* Subtle decorative radial glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 start-1/2 -translate-x-1/2 size-96 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-5 animate-fade-in">
        {/* Top Brand + Language Switcher */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center overflow-hidden rounded-xl bg-slate-950 text-sm font-black text-white shadow-sm">
              {logoUrl ? (
                <img src={logoUrl} alt={shopName} className="size-full object-cover" />
              ) : (
                shopName.slice(0, 1).toUpperCase()
              )}
            </div>
            <span className="font-heading text-sm font-extrabold tracking-tight text-slate-900">
              {shopName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeModeToggle variant="icon" />
            {locales.length > 1 && <LocaleSwitcher locales={locales} />}
          </div>
        </div>

        {/* Auth Card */}
        <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
          <LoginForm
            shopName={shopName}
            turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          />
        </div>
      </div>
    </main>
  );
}
