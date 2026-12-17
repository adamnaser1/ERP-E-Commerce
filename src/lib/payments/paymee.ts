import type { PaymentAdapter, InitOpts, InitResult, VerifyResult } from "./adapter";

export interface PaymeeCreds {
  api_key: string;
  vendor_id: string;
}

function base(mode: "sandbox" | "live") {
  return mode === "sandbox"
    ? "https://sandbox.paymee.tn/api/v2"
    : "https://app.paymee.tn/api/v2";
}

export class PaymeeAdapter implements PaymentAdapter {
  readonly provider = "paymee" as const;

  constructor(
    private creds: PaymeeCreds,
    private mode: "sandbox" | "live"
  ) {}

  private isDemoMode(): boolean {
    const k = this.creds.api_key.toLowerCase().trim();
    const v = this.creds.vendor_id.toLowerCase().trim();
    return (
      this.mode === "sandbox" &&
      (k === "demo" || k === "test" || k.startsWith("demo_") || v === "demo" || v === "test")
    );
  }

  async init(opts: InitOpts): Promise<InitResult> {
    if (this.isDemoMode()) {
      const demoRef = `demo_paymee_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const urlObj = new URL(opts.webhookUrl);
      const host = urlObj.host;
      const proto = urlObj.protocol;
      const tenant = urlObj.searchParams.get("tenant") || "";
      const payUrl = `${proto}//${host}/fr/payment-simulator?orderId=${opts.orderId}&provider=paymee&ref=${demoRef}&amount=${opts.totalMillimes}&tenant=${tenant}`;
      return { providerRef: demoRef, payUrl };
    }

    const url = `${base(this.mode)}/payments/create`;
    const nameParts = opts.customer.name.trim().split(" ");
    const firstName = nameParts[0] || "Client";
    const lastName = nameParts.slice(1).join(" ") || firstName;

    const body = {
      vendor: Number(this.creds.vendor_id) || this.creds.vendor_id,
      amount: opts.totalMillimes / 1000, // Paymee expects Dinars e.g. 50.000
      note: `Commande #${opts.orderNumber}`,
      first_name: firstName,
      last_name: lastName,
      email: opts.customer.email || undefined,
      phone: opts.customer.phone,
      return_url: opts.successUrl,
      cancel_url: opts.failUrl,
      webhook_url: opts.webhookUrl,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Token ${this.creds.api_key}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Paymee init failed ${res.status}: ${text}`);
    }

    const json = (await res.json()) as {
      status?: boolean;
      data?: { token?: string; payment_url?: string };
      message?: string;
    };

    if (!json.status || !json.data?.token || !json.data?.payment_url) {
      throw new Error(`Paymee init error: ${json.message || "Missing token or payment_url"}`);
    }

    return { providerRef: json.data.token, payUrl: json.data.payment_url };
  }

  async verify(providerRef: string): Promise<VerifyResult> {
    if (providerRef.startsWith("demo_")) {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const { data } = await createAdminClient()
        .from("payments")
        .select("status, amount_millimes")
        .eq("provider_ref", providerRef)
        .maybeSingle();

      return {
        status:
          data?.status === "paid"
            ? "paid"
            : data?.status === "failed"
              ? "failed"
              : "pending",
        amountMillimes: data?.amount_millimes ?? 0,
      };
    }

    const url = `${base(this.mode)}/payments/${providerRef}/check`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Token ${this.creds.api_key}`,
      },
    });

    if (!res.ok) {
      throw new Error(`Paymee verify failed ${res.status}`);
    }

    const json = (await res.json()) as {
      status?: boolean;
      data?: {
        payment_status?: boolean;
        amount?: number;
      };
    };

    const isPaid = json.status && json.data?.payment_status === true;
    const amountMillimes = Math.round((json.data?.amount ?? 0) * 1000);

    return {
      status: isPaid ? "paid" : "pending",
      amountMillimes,
    };
  }

  async parseWebhook(req: Request): Promise<string> {
    const url = new URL(req.url);
    const ref = url.searchParams.get("token") || url.searchParams.get("payment_ref");
    if (ref) return ref;

    try {
      const body = (await req.json()) as { token?: string; payment_token?: string };
      if (body.token) return body.token;
      if (body.payment_token) return body.payment_token;
    } catch {
      // not json
    }

    throw new Error("Paymee webhook: missing token");
  }

  refundNote(providerRef: string): string {
    return `Remboursement manuel Paymee requis. Token Paymee : ${providerRef}. Connectez-vous sur votre tableau de bord Paymee pour initier le remboursement.`;
  }
}
