import type { PaymentAdapter, InitOpts, InitResult, VerifyResult } from "./adapter";

export interface FlouciCreds {
  app_token: string;
  app_secret: string;
}

function base(mode: "sandbox" | "live") {
  return mode === "sandbox"
    ? "https://developers.flouci.com/api"
    : "https://api.flouci.com/api";
}

export class FlouciAdapter implements PaymentAdapter {
  readonly provider = "flouci" as const;

  constructor(
    private creds: FlouciCreds,
    private mode: "sandbox" | "live"
  ) {}

  private isDemoMode(): boolean {
    const t = this.creds.app_token.toLowerCase().trim();
    const s = this.creds.app_secret.toLowerCase().trim();
    return (
      this.mode === "sandbox" &&
      (t === "demo" || t === "test" || t.startsWith("demo_") || s === "demo" || s === "test")
    );
  }

  async init(opts: InitOpts): Promise<InitResult> {
    if (this.isDemoMode()) {
      const demoRef = `demo_flouci_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const urlObj = new URL(opts.webhookUrl);
      const host = urlObj.host;
      const proto = urlObj.protocol;
      const tenant = urlObj.searchParams.get("tenant") || "";
      const payUrl = `${proto}//${host}/fr/payment-simulator?orderId=${opts.orderId}&provider=flouci&ref=${demoRef}&amount=${opts.totalMillimes}&tenant=${tenant}`;
      return { providerRef: demoRef, payUrl };
    }

    const url = `${base(this.mode)}/generate_payment`;
    const body = {
      app_token: this.creds.app_token,
      app_secret: this.creds.app_secret,
      amount: opts.totalMillimes, // already in millimes
      accept_card: "true",
      session_timeout_secs: 1800,
      success_link: opts.successUrl,
      fail_link: opts.failUrl,
      developer_tracking_id: opts.orderId,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Flouci init failed ${res.status}: ${text}`);
    }

    const json = (await res.json()) as {
      success?: boolean;
      result?: { payment_id?: string; link?: string };
      message?: string;
    };

    if (!json.success || !json.result?.payment_id || !json.result?.link) {
      throw new Error(`Flouci init error: ${json.message || "Missing payment_id or link"}`);
    }

    return { providerRef: json.result.payment_id, payUrl: json.result.link };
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

    const url = `${base(this.mode)}/verify_payment/${providerRef}`;
    const res = await fetch(url, {
      headers: {
        apppublickey: this.creds.app_token,
        appsecret: this.creds.app_secret,
      },
    });

    if (!res.ok) {
      throw new Error(`Flouci verify failed ${res.status}`);
    }

    const json = (await res.json()) as {
      success?: boolean;
      result?: {
        status?: string;
        amount?: number;
      };
    };

    const statusStr = json.result?.status?.toUpperCase() ?? "";
    let status: "pending" | "paid" | "failed";
    if (statusStr === "SUCCESS") {
      status = "paid";
    } else if (statusStr === "FAILURE" || statusStr === "EXPIRED") {
      status = "failed";
    } else {
      status = "pending";
    }

    return { status, amountMillimes: json.result?.amount ?? 0 };
  }

  async parseWebhook(req: Request): Promise<string> {
    const url = new URL(req.url);
    const ref = url.searchParams.get("payment_id") || url.searchParams.get("payment_ref");
    if (ref) return ref;

    // Check JSON body if POST
    try {
      const body = (await req.json()) as { payment_id?: string };
      if (body.payment_id) return body.payment_id;
    } catch {
      // not json
    }

    throw new Error("Flouci webhook: missing payment_id");
  }

  refundNote(providerRef: string): string {
    return `Remboursement manuel Flouci requis. ID de transaction Flouci : ${providerRef}. Connectez-vous sur votre espace marchand Flouci pour effectuer le remboursement.`;
  }
}
