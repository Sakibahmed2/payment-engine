export type PaymentStatus = "pending" | "success" | "failed" | "cancelled";

export interface IPayment {
  transactionId: string;
  projectId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  gatewayData?: Record<string, any>;
  validationData?: Record<string, any>;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IPaymentFilters {
  page?: number | string;
  limit?: number | string;
  status?: string;
  projectId?: string;
  projectIds?: string[];
  customerName?: string;
  customerPhone?: string;
  transactionId?: string;
  startDate?: string;
  endDate?: string;
}
