export type TransactionStatus = "pending" | "success" | "failed" | "cancelled";

export type GatewayName = "sslcommerz" | "bkash" | "stripe";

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
