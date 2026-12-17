import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { millimesToInput } from "@/lib/money";
import { SettingsForm } from "./SettingsForm";
import { PaymentProviders } from "./PaymentProviders";
import { getPaymentProvidersAction } from "./paymentActions";
import { ShippingZonesManager } from "./ShippingZonesManager";
import { getShippingZonesAction } from "./shippingActions";

export default async function SettingsPage() {
  const { supabase, tenant } = await requireAdmin(["owner"]);
  const t = await getTranslations("admin.settings");
  const [{ data }, { providers }, { zones }] = await Promise.all([
    supabase
      .from("tenants")
      .select(
        "name, member_discount_percent, shipping_fee_millimes, free_shipping_over_millimes, shipping_tva_rate, legal_name, tax_id, trade_register, address, phone, email, timbre_fiscal_millimes, invoice_footer"
      )
      .eq("id", tenant.id)
      .single(),
    getPaymentProvidersAction(),
    getShippingZonesAction(),
  ]);

  return (
    <div className="flex flex-col gap-8 pb-12">
      <div className="flex flex-col gap-5">
        <h1 className="font-heading text-3xl">{t("title")}</h1>
        <SettingsForm
          initial={{
            name: data?.name ?? tenant.name,
            memberDiscount: Number(data?.member_discount_percent ?? 5),
            shippingFee: millimesToInput(data?.shipping_fee_millimes ?? 0),
            freeOver:
              data?.free_shipping_over_millimes != null
                ? millimesToInput(data.free_shipping_over_millimes)
                : "",
            shippingTva: Number(data?.shipping_tva_rate ?? 19),
            legalName: data?.legal_name ?? "",
            taxId: data?.tax_id ?? "",
            tradeRegister: data?.trade_register ?? "",
            address: data?.address ?? "",
            phone: data?.phone ?? "",
            email: data?.email ?? "",
            timbre: data?.timbre_fiscal_millimes
              ? millimesToInput(data.timbre_fiscal_millimes)
              : "",
            invoiceFooter: data?.invoice_footer ?? "",
          }}
        />
      </div>

      <div className="border-t border-slate-200/80 pt-8">
        <ShippingZonesManager initialZones={zones} />
      </div>

      <div className="border-t border-slate-200/80 pt-8">
        <PaymentProviders initialProviders={providers} />
      </div>
    </div>
  );
}
