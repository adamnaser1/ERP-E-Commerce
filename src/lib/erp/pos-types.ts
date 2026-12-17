export type PaymentMethod = "cash" | "card" | "check" | "credit";

export interface TunisianDenomination {
  label: string;
  valueMillimes: number;
  type: "bill" | "coin";
}

export const TUNISIAN_DENOMINATIONS: TunisianDenomination[] = [
  { label: "50 DT", valueMillimes: 50_000, type: "bill" },
  { label: "20 DT", valueMillimes: 20_000, type: "bill" },
  { label: "10 DT", valueMillimes: 10_000, type: "bill" },
  { label: "5 DT", valueMillimes: 5_000, type: "bill" },
  { label: "2 DT", valueMillimes: 2_000, type: "coin" },
  { label: "1 DT", valueMillimes: 1_000, type: "coin" },
  { label: "500 millimes", valueMillimes: 500, type: "coin" },
  { label: "200 millimes", valueMillimes: 200, type: "coin" },
  { label: "100 millimes", valueMillimes: 100, type: "coin" },
  { label: "50 millimes", valueMillimes: 50, type: "coin" },
  { label: "20 millimes", valueMillimes: 20, type: "coin" },
];

export interface Register {
  id: string;
  tenantId: string;
  locationId: string;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
  locationName?: string;
}

export interface CashSession {
  id: string;
  tenantId: string;
  registerId: string;
  openedBy: string;
  openedAt: string;
  openingFloatMillimes: number;
  closedBy: string | null;
  closedAt: string | null;
  status: "open" | "closed";
  expectedCashMillimes: number;
  countedCashMillimes: number;
  differenceMillimes: number;
  denominationCounts: Record<string, number>;
  notes: string | null;
  managerApprovedBy: string | null;
  registerName?: string;
}

export interface PosProductItem {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  priceMillimes: number;
  stock: number;
  imageUrl: string | null;
  categoryId: string | null;
  options: Record<string, string>;
}

export interface PosSaleItemInput {
  variantId: string;
  qty: number;
}

export interface PosPaymentInput {
  method: PaymentMethod;
  amountMillimes: number;
  reference?: string;
}

export interface PosSaleResult {
  orderId: string;
  orderNumber: string;
  receiptNumber: string;
  totalTtcMillimes: number;
  changeDueMillimes: number;
  alreadyProcessed: boolean;
}

export interface ZReportData {
  sessionId: string;
  registerName: string;
  status: "open" | "closed";
  openedAt: string;
  closedAt: string | null;
  openingFloatMillimes: number;
  expectedCashMillimes: number;
  countedCashMillimes: number;
  differenceMillimes: number;
  salesCount: number;
  salesTotalMillimes: number;
  cashPaymentsMillimes: number;
  cardPaymentsMillimes: number;
  checkPaymentsMillimes: number;
  creditPaymentsMillimes: number;
  totalTaxMillimes: number;
  totalDiscountsMillimes: number;
  cashInMillimes: number;
  cashOutMillimes: number;
}

export interface CustomerCreditSummary {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  creditLimitMillimes: number;
  currentCreditBalanceMillimes: number;
  availableCreditMillimes: number;
}

export interface CustomerLedgerEntry {
  id: string;
  customerId: string;
  entryType: "credit_sale" | "payment_received" | "adjustment" | "write_off";
  amountMillimes: number;
  balanceAfterMillimes: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
}

