import { IPaymentGateway } from "./gateway.interface";

export interface ManualGatewayCreatePaymentPayload {
  transactionId: string;
  amount: number;
  currency: string;
  successUrl: string;
}

export const createManualGateway = (): IPaymentGateway => {
  const createPayment: IPaymentGateway["createPayment"] = async (
    payload: ManualGatewayCreatePaymentPayload,
  ) => {
    const params = new URLSearchParams({
      transactionId: payload.transactionId,
      status: "pending",
      gateway: "manual",
      amount: String(payload.amount),
      currency: payload.currency,
    });

    return {
      success: true,
      gatewayUrl: `${payload.successUrl}?${params.toString()}`,
      data: {
        mode: "manual",
        status: "pending",
      },
    };
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async () => {
    return {
      success: true,
      data: { status: "manual_pending" },
    };
  };

  return { createPayment, verifyPayment };
};
