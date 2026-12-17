import { requireAdmin } from "@/lib/admin/session";
import { pickLocalized } from "@/lib/content";
import { ManualOrderForm, type VariantOption } from "./ManualOrderForm";

export default async function NewOrderPage() {
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin"]);
  const { data: products } = await supabase.from("products").select("id, name")
    .eq("tenant_id", tenant.id).eq("status", "active").limit(500);
  const ids = (products ?? []).map((p: { id: string }) => p.id);
  const { data: variants } = ids.length
    ? await supabase.from("product_variants").select("id, product_id, options, price_millimes, stock, track_stock").eq("tenant_id", tenant.id).in("product_id", ids).limit(1000)
    : { data: [] };

  const names = new Map((products ?? []).map((p: { id: string; name: unknown }) => [p.id, pickLocalized(p.name, locale, tenant.default_locale)]));
  const options: VariantOption[] = (variants ?? []).map((v: { id: string; product_id: string; options: { label?: string } | null; price_millimes: number; stock: number; track_stock: boolean }) => ({
    id: v.id,
    label: [names.get(v.product_id), v.options?.label].filter(Boolean).join(" - "),
    price: v.price_millimes,
    stock: v.track_stock ? v.stock : null,
  })).sort((a: VariantOption, b: VariantOption) => a.label.localeCompare(b.label, locale));

  return <ManualOrderForm options={options} currency={tenant.currency} />;
}
