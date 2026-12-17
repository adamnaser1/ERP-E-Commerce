import { getCurrentCustomer } from "@/lib/shop/customer";
import { ShopHeaderClient, type HeaderCategory } from "./ShopHeaderClient";

export async function ShopHeader({
  name,
  logoUrl,
  locales,
  categories = [],
}: {
  name: string;
  logoUrl: string | null;
  locales: string[];
  categories?: HeaderCategory[];
}) {
  const customer = await getCurrentCustomer();

  return (
    <ShopHeaderClient
      name={name}
      logoUrl={logoUrl}
      locales={locales}
      categories={categories}
      customer={customer}
    />
  );
}
