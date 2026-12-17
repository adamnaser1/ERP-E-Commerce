import { redirect } from "next/navigation";

export default async function TrackOrderRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ order?: string; phone?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams();
  if (sp.order) qs.set("order", sp.order);
  if (sp.phone) qs.set("phone", sp.phone);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/${locale}/order-tracking${suffix}`);
}
