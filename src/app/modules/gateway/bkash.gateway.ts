import { IPaymentGateway } from "./gateway.interface";

export interface BkashGatewayCredentials {
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  callbackUrl: string;
  /** Optional override (defaults to bKash sandbox). */
  baseUrl?: string;
}

type BkashTokenResponse = {
  id_token: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
};

export const createBkashGateway = (
  creds: BkashGatewayCredentials,
): IPaymentGateway => {
  const baseUrl =
    creds.baseUrl ??
    process.env.BKASH_BASE_URL ??
    "https://tokenized.sandbox.bka.sh/v1.2.0-beta";

  const getToken = async (): Promise<BkashTokenResponse> => {
    const res = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        username: creds.username,
        password: creds.password,
      } as any,
      body: JSON.stringify({
        app_key: creds.appKey,
        app_secret: creds.appSecret,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`bKash token grant failed: ${res.status} ${text}`);
    }

    return (await res.json()) as BkashTokenResponse;
  };

  const postWithToken = async <T>(path: string, body: unknown): Promise<T> => {
    const token = await getToken();

    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: token.id_token,
        "X-APP-Key": creds.appKey,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`bKash request failed: ${res.status} ${text}`);
    }

    return (await res.json()) as T;
  };

  const createPayment: IPaymentGateway["createPayment"] = async (payload: {
    amount: number;
    currency: string;
    transactionId: string;
    payerReference?: string;
  }) => {
    const data = await postWithToken<any>("/tokenized/checkout/create", {
      mode: "0011",
      payerReference: payload.payerReference ?? "",
      callbackURL: creds.callbackUrl,
      amount: payload.amount.toFixed(2),
      currency: payload.currency,
      intent: "sale",
      merchantInvoiceNumber: payload.transactionId,
    });

    if (!data?.bkashURL || !data?.paymentID) {
      throw new Error(
        `bKash rejected the request: ${data?.statusMessage ?? "unknown"}`,
      );
    }

    return { success: true, gatewayUrl: data.bkashURL as string, data };
  };

  const verifyPayment: IPaymentGateway["verifyPayment"] = async (payload: {
    paymentID: string;
  }) => {
    const data = await postWithToken<any>("/tokenized/checkout/execute", {
      paymentID: payload.paymentID,
    });
    return { success: true, data };
  };

  return { createPayment, verifyPayment };
};
