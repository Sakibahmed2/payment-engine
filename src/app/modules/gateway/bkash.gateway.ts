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

const getBkashStatusHint = (status: number): string => {
  if (status === 400) return "Check request payload and bKash gateway fields.";
  if (status === 401 || status === 403) {
    return "Check bKash app key/secret and username/password.";
  }
  if (status === 404) {
    return "Check bKash base URL and API path configuration.";
  }
  if (status >= 500) {
    return "bKash service is temporarily unavailable. Please try again.";
  }
  return "Please verify bKash gateway configuration.";
};

const getResponseText = async (res: Response): Promise<string> => {
  try {
    const text = (await res.text()).trim();
    return text.slice(0, 180);
  } catch {
    return "";
  }
};

export const createBkashGateway = (
  creds: BkashGatewayCredentials,
): IPaymentGateway => {
  const baseUrl =
    creds.baseUrl ??
    process.env.BKASH_BASE_URL ??
    "https://tokenized.sandbox.bka.sh/v1.2.0-beta";

  const getToken = async (): Promise<BkashTokenResponse> => {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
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
    } catch {
      throw new Error(
        "Unable to reach bKash gateway. Check internet access and bKash base URL.",
      );
    }

    if (!res.ok) {
      const text = await getResponseText(res);
      const hint = getBkashStatusHint(res.status);
      const detailText = text ? ` Details: ${text}` : "";
      throw new Error(
        `bKash token grant failed (${res.status}). ${hint}${detailText}`,
      );
    }

    return (await res.json()) as BkashTokenResponse;
  };

  const postWithToken = async <T>(path: string, body: unknown): Promise<T> => {
    const token = await getToken();

    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: token.id_token,
          "X-APP-Key": creds.appKey,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error(
        "Unable to reach bKash gateway during payment request. Please try again.",
      );
    }

    if (!res.ok) {
      const text = await getResponseText(res);
      const hint = getBkashStatusHint(res.status);
      const detailText = text ? ` Details: ${text}` : "";
      throw new Error(
        `bKash request failed (${res.status}). ${hint}${detailText}`,
      );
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
