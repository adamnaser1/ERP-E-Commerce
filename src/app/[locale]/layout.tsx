import "../globals.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing, isRtl } from "@/i18n/routing";
import { getTenant } from "@/lib/tenant";
import { themeToCssVars } from "@/lib/theme";
import { fontVariables } from "@/lib/fonts";

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  const name = tenant?.name ?? "Shop";
  return {
    title: { default: name, template: `%s | ${name}` },
    icons: tenant?.theme.favicon_url ? { icon: tenant.theme.favicon_url } : undefined,
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const tenant = await getTenant();
  // Unknown domain, or a language this client didn't enable => 404.
  if (!tenant || !tenant.locales.includes(locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages();
  const vars = themeToCssVars(tenant.theme?.tokens, locale);

  return (
    <html
      lang={locale}
      dir={isRtl(locale) ? "rtl" : "ltr"}
      className={fontVariables}
      style={vars as React.CSSProperties}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem('theme-mode');if(!m){var c=document.cookie.match(/(?:^|; )theme-mode=([^;]+)/);m=c?c[1]:'';}if(m==='dark'){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="bg-background font-body text-foreground antialiased" suppressHydrationWarning>
        <NextIntlClientProvider locale={locale} messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
