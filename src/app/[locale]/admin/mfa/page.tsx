import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { MfaForm } from "./MfaForm";

export default async function MfaPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; aal?: string } | undefined;
  const locale = await getLocale();
  if (!claims?.sub) return redirect({ href: "/admin/login", locale });
  if (claims.aal === "aal2") return redirect({ href: "/admin", locale });

  const tenant = await getTenant();
  const shopName = tenant?.name ?? "Shop";

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white/95 p-6 sm:p-8 shadow-2xl backdrop-blur-md animate-fade-in">
        <div className="mb-4 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <div className="flex items-center gap-2">
            <span>🛡️</span>
            <span>{shopName} · 2FA</span>
          </div>
          <ThemeModeToggle variant="icon" />
        </div>
        <MfaForm />
      </div>
    </main>
  );
}
