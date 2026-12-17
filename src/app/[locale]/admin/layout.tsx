import type { Metadata } from "next";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { getMessages } from "next-intl/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const messages = (await getMessages()) as Record<string, AbstractIntlMessages>;
  // Only the admin texts are sent to the browser here.
  return <NextIntlClientProvider messages={{ admin: messages.admin }}>{children}</NextIntlClientProvider>;
}
