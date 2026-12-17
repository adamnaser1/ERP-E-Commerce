export type PaymentStatus = "pending" | "paid" | "failed";

export interface InitOpts {
  orderId: string;
  orderNumber: number;
  totalMillimes: number;
  currency: string;
  customer: { name: string; phone: string; email?: string | null };
  webhookUrl: string;
  successUrl: string;
  failUrl: string;
}

export interface InitResult {
  providerRef: string;
  payUrl: string;
}

export interface VerifyResult {
  status: PaymentStatus;
  amountMillimes: number;
}

export interface PaymentAdapter {
  provider: "konnect" | "flouci" | "paymee";
  init(opts: InitOpts): Promise<InitResult>;
  verify(providerRef: string): Promise<VerifyResult>;
  /** Extracts provider ref from the incoming webhook request */
  parseWebhook(req: Request): Promise<string>;
  /** Human-readable refund instructions for manual processing */
  refundNote(providerRef: string): string;
}

