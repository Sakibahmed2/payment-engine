import { IPaymentGateway } from "./gateway.interface";
import { sslCommerzService } from "./sslcommerz.service";

export interface SSLCommerzGatewayCredentials {
  storeId: string;
  storePass: string;
  paymentApi: string;
  validationApi: string;
}

export const createSSLCommerzGateway = (
  creds: SSLCommerzGatewayCredentials,
): IPaymentGateway => {
  const createPayment: IPaymentGateway["createPayment"] = async (payload: {
    amount: number;
    transactionId: string;
    successUrl: string;
    failUrl: string;
    cancelUrl: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
  }) => {
    return sslCommerzService.sslCommerzPaymentInit({
      paymentApi: creds.paymentApi,
      storeId: creds.storeId,
      storePass: creds.storePass,
      amount: payload.amount,
      transactionId: payload.transactionId,
      successUrl: payload.successUrl,
      failUrl: payload.failUrl,
      cancelUrl: payload.cancelUrl,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone,
    });
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async (payload: {
    valId: string;
  }) => {
    return sslCommerzService.validatePayment(
      payload.valId,
      creds.validationApi,
      creds.storeId,
      creds.storePass,
    );
  };

  return { createPayment, verifyPayment };
};
