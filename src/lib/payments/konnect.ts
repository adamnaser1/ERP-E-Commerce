import type { PaymentAdapter, InitOpts, InitResult, VerifyResult } from "./adapter";

export interface KonnectCreds {
  api_key: string;
  wallet_id: string;
}

function base(mode: "sandbox" | "live") {
  return mode === "sandbox"
    ? "https://api.sandbox.konnect.network/api/v2"
    : "https://api.konnect.network/api/v2";
}

export class KonnectAdapter implements PaymentAdapter {
  readonly provider = "konnect" as const;

  constructor(
    private creds: KonnectCreds,
    private mode: "sandbox" | "live"
  ) {}

  private isDemoMode(): boolean {
    const k = this.creds.api_key.toLowerCase().trim();
    const w = this.creds.wallet_id.toLowerCase().trim();
    return (
      this.mode === "sandbox" &&
      (k === "demo" || k === "test" || k.startsWith("demo_") || w === "demo" || w === "test")
    );
  }

  async init(opts: InitOpts): Promise<InitResult> {
    // If in demo simulator mode, redirect to the built-in Sandbox Simulator
    if (this.isDemoMode()) {
      const demoRef = `demo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const urlObj = new URL(opts.webhookUrl);
      const host = urlObj.host;
      const proto = urlObj.protocol;
      const tenant = urlObj.searchParams.get("tenant") || "";
      const payUrl = `${proto}//${host}/fr/payment-simulator?orderId=${opts.orderId}&provider=konnect&ref=${demoRef}&amount=${opts.totalMillimes}&tenant=${tenant}`;
      return { providerRef: demoRef, payUrl };
    }

    const url = `${base(this.mode)}/payments/init-payment`;
    const nameParts = opts.customer.name.trim().split(" ");
    const firstName = nameParts[0] || "Client";
    const lastName = nameParts.slice(1).join(" ") || firstName;

    const body = {
      receiverWalletId: this.creds.wallet_id,
      token: "TND",
      amount: opts.totalMillimes, // already in millimes
      type: "immediate",
      description: `Commande #${opts.orderNumber}`,
      orderId: opts.orderId,
      webhook: opts.webhookUrl,
      successUrl: opts.successUrl,
      failUrl: opts.failUrl,
      firstName,
      lastName,
      email: opts.customer.email || undefined,
      phoneNumber: opts.customer.phone,
      lifespan: 30, // minutes
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.creds.api_key,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Konnect init failed ${res.status}: ${text}`);
    }

    const json = (await res.json()) as { paymentRef?: string; payUrl?: string };
    if (!json.paymentRef || !json.payUrl) {
      throw new Error("Konnect init: missing paymentRef or payUrl in response");
    }

    return { providerRef: json.paymentRef, payUrl: json.payUrl };
  }

  async verify(providerRef: string): Promise<VerifyResult> {
    // If demo ref, verify from database state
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

    const url = `${base(this.mode)}/payments/${providerRef}`;
    const res = await fetch(url, {
      headers: { "x-api-key": this.creds.api_key },
    });

    if (!res.ok) {
      throw new Error(`Konnect verify failed ${res.status}`);
    }

    const json = (await res.json()) as {
      payment?: {
        status?: string;
        amount?: number;
        transactions?: Array<{ status?: string }>;
      };
    };

    const payment = json.payment;
    const kStatus = payment?.status ?? "";
    const hasSuccessTx = (payment?.transactions ?? []).some(
      (tx) => tx.status === "success"
    );

    let status: "pending" | "paid" | "failed";
    if (kStatus === "completed" && hasSuccessTx) {
      status = "paid";
    } else if (kStatus === "failed" || kStatus === "expired" || kStatus === "cancelled") {
      status = "failed";
    } else {
      status = "pending";
    }

    return { status, amountMillimes: payment?.amount ?? 0 };
  }

  async parseWebhook(req: Request): Promise<string> {
    // Konnect sends GET ?payment_ref=xxx
    const url = new URL(req.url);
    const ref = url.searchParams.get("payment_ref");
    if (!ref) throw new Error("Konnect webhook: missing payment_ref");
    return ref;
  }

  refundNote(providerRef: string): string {
    return `Remboursement manuel Konnect requis. Référence de paiement : ${providerRef}. Accédez au portail Konnect pour effectuer le remboursement.`;
  }
}
