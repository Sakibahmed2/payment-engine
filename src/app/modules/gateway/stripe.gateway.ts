import { IPaymentGateway } from "./gateway.interface";
import Stripe from "stripe";

export interface StripeGatewayCredentials {
  secretKey: string;
  webhookSecret?: string;
}

export const createStripeGateway = (
  creds: StripeGatewayCredentials,
): IPaymentGateway => {
  const stripe = new Stripe(creds.secretKey);

  const createPayment: IPaymentGateway["createPayment"] = async (payload: {
    amount: number;
    currency: string;
    transactionId: string;
    projectId: string;
    successUrl: string;
    cancelUrl: string;
  }) => {
    const unitAmount = Math.round(payload.amount * 100);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: payload.currency.toLowerCase(),
            unit_amount: unitAmount,
            product_data: { name: "Payment" },
          },
        },
      ],
      success_url: payload.successUrl,
      cancel_url: payload.cancelUrl,
      metadata: {
        transactionId: payload.transactionId,
        projectId: payload.projectId,
      },
    });

    if (!session.url) throw new Error("Stripe session URL is missing");
    return { success: true, gatewayUrl: session.url, data: session };
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async (payload: {
    rawBody: Buffer;
    signature: string;
    webhookSecret: string;
  }) => {
    const event = stripe.webhooks.constructEvent(
      payload.rawBody,
      payload.signature,
      payload.webhookSecret,
    );
    return { success: true, event };
  };

  return { createPayment, verifyPayment };
};
