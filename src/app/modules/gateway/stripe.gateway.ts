import { IPaymentGateway } from "./gateway.interface";
import Stripe from "stripe";

export type StripeConfigVersion = "v1" | "v2";

export interface StripeGatewayCredentials {
  secretKey: string;
  webhookSecret?: string;
  configVersion?: StripeConfigVersion;
}

interface StripeGatewayProfile {
  minimumAmountsMinor: Record<string, number>;
}

const STRIPE_GATEWAY_PROFILES: Record<
  StripeConfigVersion,
  StripeGatewayProfile
> = {
  v1: {
    // Legacy profile.
    minimumAmountsMinor: {
      bdt: 10000,
    },
  },
  v2: {
    // Updated profile.
    minimumAmountsMinor: {
      bdt: 5000,
    },
  },
};

const formatMinorAmount = (minorAmount: number, currency: string): string => {
  return `${(minorAmount / 100).toFixed(2)} ${currency.toUpperCase()}`;
};

export const createStripeGateway = (
  creds: StripeGatewayCredentials,
): IPaymentGateway => {
  const configVersion: StripeConfigVersion = creds.configVersion ?? "v1";
  const profile =
    STRIPE_GATEWAY_PROFILES[configVersion] || STRIPE_GATEWAY_PROFILES.v1;
  const stripe = new Stripe(creds.secretKey);

  const createPayment: IPaymentGateway["createPayment"] = async (payload: {
    amount: number;
    currency: string;
    transactionId: string;
    projectId: string;
    successUrl: string;
    cancelUrl: string;
  }) => {
    const currency = payload.currency.toLowerCase();
    const unitAmount = Math.round(payload.amount * 100);
    const minimumAmount = profile.minimumAmountsMinor[currency];

    if (minimumAmount && unitAmount < minimumAmount) {
      throw new Error(
        `Stripe minimum amount for ${currency.toUpperCase()} is ${formatMinorAmount(minimumAmount, currency)}. Please increase the payment amount.`,
      );
    }

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: payload.transactionId,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency,
              unit_amount: unitAmount,
              product_data: { name: "Payment" },
            },
          },
        ],
        success_url: payload.successUrl,
        cancel_url: payload.cancelUrl,
        payment_intent_data: {
          metadata: {
            transactionId: payload.transactionId,
            projectId: payload.projectId,
          },
        },
        metadata: {
          transactionId: payload.transactionId,
          projectId: payload.projectId,
        },
      });
    } catch (error: any) {
      const message =
        error?.type === "StripeAuthenticationError"
          ? "Stripe authentication failed. Check Stripe secret key."
          : error?.type === "StripeInvalidRequestError"
            ? `Stripe rejected the request: ${error?.message || "invalid request"}`
            : `Stripe gateway error: ${error?.message || "unknown error"}`;
      throw new Error(message);
    }

    if (!session.url) throw new Error("Stripe session URL is missing");
    return { success: true, gatewayUrl: session.url, data: session };
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async (payload: {
    rawBody: Buffer;
    signature: string;
    webhookSecret: string;
  }) => {
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(
        payload.rawBody,
        payload.signature,
        payload.webhookSecret,
      );
    } catch {
      throw new Error(
        "Stripe webhook signature verification failed. Check webhook secret.",
      );
    }
    return { success: true, event };
  };

  return { createPayment, verifyPayment };
};
