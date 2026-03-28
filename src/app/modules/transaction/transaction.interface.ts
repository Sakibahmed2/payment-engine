export type TransactionStatus = "pending" | "success" | "failed" | "cancelled";

export const PAYMENT_GATEWAY_NAMES = [
  "sslcommerz",
  "bkash",
  "stripe",
  "crypto",
  "manual",
] as const;

export type GatewayName = (typeof PAYMENT_GATEWAY_NAMES)[number];

export interface ITransaction {
  transactionId: string;
  projectId: string;

  gateway: GatewayName;

  amount: number;
  currency: string;
  status: TransactionStatus;

  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;

  paymentData?: Record<string, any>;
  verificationData?: Record<string, any>;

  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
