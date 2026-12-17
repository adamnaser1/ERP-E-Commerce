import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { Link } from "@/i18n/navigation";

type CheckItem = {
  key: string;
  label: string;
  done: boolean;
  href: string;
};

export async function OnboardingChecklist({ tenantId }: { tenantId: string }) {
  const admin = createAdminClient();

  const [
    { data: tenant },
    { count: activeProducts },
    { count: verifiedDomains },
  ] = await Promise.all([
    admin
      .from("tenants")
      .select("legal_name, tax_id, phone, email")
      .eq("id", tenantId)
      .maybeSingle(),
    admin
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
    admin
      .from("tenant_domains")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("is_verified", true),
  ]);

  const items: CheckItem[] = [
    {
      key: "fiscal",
      label: "Identité fiscale renseignée",
      done: !!(tenant?.legal_name && tenant?.tax_id),
      href: "/admin/settings",
    },
    {
      key: "product",
      label: "Premier produit publié",
      done: (activeProducts ?? 0) > 0,
      href: "/admin/products",
    },
    {
      key: "domain",
      label: "Domaine personnalisé vérifié",
      done: (verifiedDomains ?? 0) > 0,
      href: "/admin/settings",
    },
    {
      key: "payment",
      label: "Contact & paiement configurés",
      done: !!(tenant?.phone && tenant?.email),
      href: "/admin/settings",
    },
  ];

  const incomplete = items.filter((i) => !i.done);
  if (incomplete.length === 0) return null; // All done — hide checklist

  return (
    <div className="rounded-theme border border-amber-200/60 bg-amber-50/40 p-5 space-y-3">
      <div className="flex items-center gap-2">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-amber-600 shrink-0">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" strokeLinecap="round"/>
          <line x1="12" y1="16" x2="12.01" y2="16" strokeLinecap="round"/>
        </svg>
        <h3 className="text-sm font-semibold text-amber-900">
          Checklist de démarrage ({items.filter((i) => i.done).length}/{items.length})
        </h3>
      </div>

      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-3">
            {item.done ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-emerald-600 shrink-0">
                <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-neutral-400 shrink-0">
                <circle cx="12" cy="12" r="9"/>
              </svg>
            )}
            <span className={`text-sm ${item.done ? "line-through text-neutral-400" : "text-neutral-700"}`}>
              {item.label}
            </span>
            {!item.done && (
              <Link
                href={item.href}
                className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-amber-700 hover:underline"
              >
                Configurer →
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

