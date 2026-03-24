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
      status: "success",
      gateway: "manual",
      amount: String(payload.amount),
      currency: payload.currency,
    });

    return {
      success: true,
      gatewayUrl: `${payload.successUrl}?${params.toString()}`,
      data: {
        mode: "manual",
        status: "success",
      },
    };
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async () => {
    return {
      success: true,
      data: { status: "manual_verified" },
    };
  };

  return { createPayment, verifyPayment };
};
