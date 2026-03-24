interface ISslCommerzPaymentInit {
  paymentApi: string;
  storeId: string;
  storePass: string;
  amount: number;
  transactionId: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress?: string;
  customerCity?: string;
  customerCountry?: string;
  productName?: string;
  productCategory?: string;
  productProfile?: string;
}

const getHttpStatusHint = (status: number): string => {
  if (status === 400) {
    return "Check transaction payload and required fields.";
  }
  if (status === 401 || status === 403) {
    return "Check SSLCommerz store ID/store password credentials.";
  }
  if (status === 404) {
    return "Check SSLCommerz payment API URL in project gateway settings.";
  }
  if (status >= 500) {
    return "SSLCommerz is unavailable right now. Please try again shortly.";
  }
  return "Please verify SSLCommerz configuration and try again.";
};

const getResponseDetails = async (res: Response): Promise<string> => {
  try {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      const reason =
        data?.failedreason ||
        data?.error ||
        data?.message ||
        data?.status ||
        "";
      return String(reason || "").trim();
    }

    const text = (await res.text()).trim();
    return text.slice(0, 180);
  } catch {
    return "";
  }
};

const sslCommerzPaymentInit = async (payload: ISslCommerzPaymentInit) => {
  const formBody = new URLSearchParams({
    store_id: payload.storeId,
    store_passwd: payload.storePass,
    total_amount: payload.amount.toFixed(2),
    currency: "BDT",
    tran_id: payload.transactionId,
    success_url: payload.successUrl,
    fail_url: payload.failUrl,
    cancel_url: payload.cancelUrl,
    cus_name: payload.customerName,
    cus_email: payload.customerEmail,
    cus_phone: payload.customerPhone,
    cus_add1: payload.customerAddress ?? "N/A",
    cus_city: payload.customerCity ?? "N/A",
    cus_country: payload.customerCountry ?? "Bangladesh",
    shipping_method: "NO",
    product_name: payload.productName ?? "Payment",
    product_category: payload.productCategory ?? "General",
    product_profile: payload.productProfile ?? "general",
  }).toString();

  let res: Response;
  try {
    res = await fetch(payload.paymentApi, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody,
    });
  } catch {
    throw new Error(
      "Unable to reach SSLCommerz gateway. Check internet access and payment API URL.",
    );
  }

  if (!res.ok) {
    const hint = getHttpStatusHint(res.status);
    const details = await getResponseDetails(res);
    const detailText = details ? ` Details: ${details}` : "";
    throw new Error(
      `SSLCommerz request failed (${res.status}). ${hint}${detailText}`,
    );
  }

  let paymentData: any;
  try {
    paymentData = await res.json();
  } catch {
    throw new Error(
      "SSLCommerz returned an invalid response format. Please verify gateway API settings.",
    );
  }

  if (!paymentData?.GatewayPageURL) {
    const reason =
      paymentData?.failedreason ?? paymentData?.status ?? "unknown";
    throw new Error(`SSLCommerz rejected the request: ${reason}`);
  }

  return {
    success: true,
    gatewayUrl: paymentData.GatewayPageURL as string,
    data: paymentData,
  };
};

const validatePayment = async (
  valId: string,
  validationApi: string,
  storeId: string,
  storePass: string,
): Promise<{ success: boolean; data?: any; message?: string }> => {
  try {
    const params = new URLSearchParams({
      val_id: valId,
      store_id: storeId,
      store_passwd: storePass,
      format: "json",
    });

    const res = await fetch(`${validationApi}?${params.toString()}`);

    if (!res.ok) {
      const hint = getHttpStatusHint(res.status);
      const details = await getResponseDetails(res);
      const detailText = details ? ` Details: ${details}` : "";
      throw new Error(
        `SSLCommerz validation failed (${res.status}). ${hint}${detailText}`,
      );
    }

    const data = await res.json();
    return { success: true, data };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
};

export const sslCommerzService = {
  sslCommerzPaymentInit,
  validatePayment,
};
