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

  const res = await fetch(payload.paymentApi, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formBody,
  });

  if (!res.ok) {
    throw new Error(`SSLCommerz gateway error: ${res.status}`);
  }

  const paymentData = await res.json();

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
      throw new Error("Validation request failed");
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
