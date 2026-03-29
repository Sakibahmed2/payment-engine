import { IPaymentGateway } from "./gateway.interface";
import { APP_PATHS, buildAbsoluteUrl } from "../../config/url.config";

export interface CryptoGatewayCredentials {
  apiKey: string;
  baseUrl?: string;
  ipnCallbackUrl?: string;
  ipnKey?: string;
}

export interface CryptoCreatePaymentPayload {
  amount: number;
  priceCurrency?: string;
  payCurrency?: string;
  orderId: string;
  description: string;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CryptoVerifyPaymentPayload {
  paymentId: string;
}

const DEFAULT_NOWPAYMENTS_BASE_URL =
  process.env.NOWPAYMENTS_API_URL || "https://api.nowpayments.io/v1";

const DEFAULT_PAY_CURRENCY =
  process.env.NOWPAYMENTS_DEFAULT_PAY_CURRENCY || "usdttrc20";

const PAY_CURRENCY_FALLBACKS = (
  process.env.NOWPAYMENTS_PAY_CURRENCY_FALLBACKS ||
  "usdttrc20,usdterc20,usdtbsc"
)
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);

const NOWPAYMENTS_RATE_LIMIT_RETRIES = Number(
  process.env.NOWPAYMENTS_RATE_LIMIT_RETRIES || 2,
);
const NOWPAYMENTS_RATE_LIMIT_BACKOFF_MS = Number(
  process.env.NOWPAYMENTS_RATE_LIMIT_BACKOFF_MS || 1200,
);
const NOWPAYMENTS_HTTP_TIMEOUT_MS = Number(
  process.env.NOWPAYMENTS_HTTP_TIMEOUT_MS || 12000,
);
const NOWPAYMENTS_CURRENCIES_CACHE_TTL_MS = Number(
  process.env.NOWPAYMENTS_CURRENCIES_CACHE_TTL_MS || 5 * 60 * 1000,
);
const NOWPAYMENTS_ENABLE_CURRENCIES_PREFETCH =
  String(process.env.NOWPAYMENTS_ENABLE_CURRENCIES_PREFETCH || "false") ===
  "true";
const NOWPAYMENTS_ALLOW_ADDRESS_FALLBACK =
  String(process.env.NOWPAYMENTS_ALLOW_ADDRESS_FALLBACK || "false") === "true";
const NOWPAYMENTS_MAX_FALLBACK_PAY_CURRENCY_CANDIDATES = Number(
  process.env.NOWPAYMENTS_MAX_FALLBACK_PAY_CURRENCY_CANDIDATES || 3,
);
const NOWPAYMENTS_HOSTED_CHECKOUT_RETRY_PAY_CURRENCIES = (
  process.env.NOWPAYMENTS_HOSTED_CHECKOUT_RETRY_PAY_CURRENCIES ||
  "usdttrc20,usdterc20,usdtbsc"
)
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const NOWPAYMENTS_MAX_HOSTED_URL_RETRIES = Number(
  process.env.NOWPAYMENTS_MAX_HOSTED_URL_RETRIES || 1,
);
const NOWPAYMENTS_PREFERRED_PAY_CURRENCIES = (
  process.env.NOWPAYMENTS_PREFERRED_PAY_CURRENCIES ||
  "usdttrc20,usdterc20,usdtbsc,btc,eth,trx,ltc,bnb"
)
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const NOWPAYMENTS_BDT_PER_USD = Number(
  process.env.NOWPAYMENTS_BDT_PER_USD || 122,
);
const NOWPAYMENTS_PREFER_INVOICE =
  String(process.env.NOWPAYMENTS_PREFER_INVOICE || "true") === "true";
const NOWPAYMENTS_INVOICE_FIXED_RATE =
  String(process.env.NOWPAYMENTS_INVOICE_FIXED_RATE || "false") === "true";
const NOWPAYMENTS_INVOICE_ALLOW_COIN_SELECTION =
  String(process.env.NOWPAYMENTS_INVOICE_ALLOW_COIN_SELECTION || "true") ===
  "true";

const NOWPAYMENTS_FIAT_PER_USD_RATES = (
  process.env.NOWPAYMENTS_FIAT_PER_USD_RATES || ""
)
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean)
  .reduce<Record<string, number>>((acc, pair) => {
    const [currencyRaw, rateRaw] = pair.split(":").map((x) => x.trim());
    const rate = Number(rateRaw);
    if (currencyRaw && Number.isFinite(rate) && rate > 0) {
      acc[currencyRaw] = rate;
    }
    return acc;
  }, {});

interface CurrencyCacheEntry {
  expiresAt: number;
  values: Set<string>;
}

const nowPaymentsCurrenciesCache = new Map<string, CurrencyCacheEntry>();

const getErrorDetails = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return "unknown error";
};

const readResponseBody = async (response: Response): Promise<unknown> => {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = (await response.text()).trim();
  return text || null;
};

const buildIpnCallbackUrl = (creds: CryptoGatewayCredentials): string => {
  if (creds.ipnCallbackUrl) {
    return creds.ipnCallbackUrl;
  }

  const baseUrl = process.env.SERVER_URL || process.env.BASE_URL;
  if (!baseUrl) {
    throw new Error(
      "SERVER_URL is required to build NOWPayments webhook callback URL",
    );
  }

  return buildAbsoluteUrl(baseUrl, APP_PATHS.paymentNowpaymentsWebhook);
};

const normalizePayCurrency = (value?: string): string => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (!normalized) {
    return DEFAULT_PAY_CURRENCY;
  }

  // NOWPayments often needs chain-specific tickers for USDT.
  if (normalized === "usdt") {
    return DEFAULT_PAY_CURRENCY;
  }

  return normalized;
};

const filterSupportedCurrencies = (
  candidates: string[],
  supportedCurrencies: Set<string> | null,
): string[] => {
  if (!supportedCurrencies || supportedCurrencies.size === 0) {
    return candidates;
  }

  const filtered = candidates.filter((currency) =>
    supportedCurrencies.has(currency),
  );

  // Keep runtime resilient if NOWPayments capability endpoint is temporarily inconsistent.
  return filtered.length ? filtered : candidates;
};

const sleep = async (ms: number): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const getRetryAfterMs = (response: Response): number | null => {
  const retryAfterHeader = response.headers.get("retry-after");
  if (!retryAfterHeader) return null;

  const seconds = Number(retryAfterHeader);
  if (!Number.isNaN(seconds) && seconds > 0) {
    return Math.round(seconds * 1000);
  }

  const dateMs = Date.parse(retryAfterHeader);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? delta : null;
  }

  return null;
};

const fetchWithTimeout = async (
  url: string,
  options: RequestInit,
  timeoutMs: number,
): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
};

const extractCurrencyList = (data: unknown): string[] => {
  if (Array.isArray(data)) {
    return data
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
  }

  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const nested = record.currencies;
    if (Array.isArray(nested)) {
      return nested
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
    }
  }

  return [];
};

const getSupportedCurrencies = async (
  baseUrl: string,
  apiKey: string,
): Promise<Set<string> | null> => {
  const now = Date.now();
  const cacheKey = `${baseUrl}|${apiKey}`;
  const cached = nowPaymentsCurrenciesCache.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    return cached.values;
  }

  try {
    const response = await fetchWithTimeout(
      `${baseUrl}/currencies`,
      {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
        },
      },
      NOWPAYMENTS_HTTP_TIMEOUT_MS,
    );

    if (!response.ok) {
      return null;
    }

    const body = await readResponseBody(response);
    const list = extractCurrencyList(body);
    if (!list.length) {
      return null;
    }

    const values = new Set(list);
    nowPaymentsCurrenciesCache.set(cacheKey, {
      values,
      expiresAt: now + NOWPAYMENTS_CURRENCIES_CACHE_TTL_MS,
    });
    return values;
  } catch {
    return null;
  }
};

const normalizePriceCurrency = (value?: string): string => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (!normalized) {
    return "usd";
  }

  return normalized;
};

const roundTo = (value: number, digits: number): number => {
  const factor = Math.pow(10, digits);
  return Math.round(value * factor) / factor;
};

interface PriceOption {
  amount: number;
  currency: string;
  reason: string;
}

const resolvePerUsdRate = (currency: string): number | null => {
  if (currency === "bdt") {
    return Number.isFinite(NOWPAYMENTS_BDT_PER_USD) &&
      NOWPAYMENTS_BDT_PER_USD > 0
      ? NOWPAYMENTS_BDT_PER_USD
      : 122;
  }

  const mapped = NOWPAYMENTS_FIAT_PER_USD_RATES[currency];
  if (Number.isFinite(mapped) && mapped > 0) {
    return mapped;
  }

  return null;
};

const buildPriceOptions = (
  amount: number,
  requestedCurrency?: string,
  supportedCurrencies?: Set<string> | null,
): PriceOption[] => {
  const primaryCurrency = normalizePriceCurrency(requestedCurrency);
  const options: PriceOption[] = [
    {
      amount,
      currency: primaryCurrency,
      reason: "primary",
    },
  ];

  if (
    supportedCurrencies &&
    supportedCurrencies.size > 0 &&
    supportedCurrencies.has(primaryCurrency)
  ) {
    return options;
  }

  const perUsdRate = resolvePerUsdRate(primaryCurrency);
  if (perUsdRate) {
    const usdAmount = roundTo(amount / perUsdRate, 2);
    options.push({
      amount: usdAmount,
      currency: "usd",
      reason: `fallback_${primaryCurrency}_to_usd@${perUsdRate}`,
    });
  }

  return options;
};

const isAbsoluteHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed);
};

const resolveGatewayUrl = (data: Record<string, any>): string => {
  const candidateKeys = [
    "invoice_url",
    "payment_url",
    "pay_url",
    "payment_status_url",
  ] as const;

  for (const key of candidateKeys) {
    const value = data?.[key];
    if (isAbsoluteHttpUrl(value)) {
      return value;
    }
  }

  throw new Error(
    "NOWPayments did not return a valid checkout URL. Check invoice_url/payment_url in response.",
  );
};

const initiateHostedInvoice = async (
  payload: CryptoCreatePaymentPayload,
  creds: CryptoGatewayCredentials,
): Promise<Record<string, any> | null> => {
  const baseUrl = creds.baseUrl ?? DEFAULT_NOWPAYMENTS_BASE_URL;
  const ipnCallbackUrl = buildIpnCallbackUrl(creds);
  const supportedCurrencies = NOWPAYMENTS_ENABLE_CURRENCIES_PREFETCH
    ? await getSupportedCurrencies(baseUrl, creds.apiKey)
    : null;
  const payCurrencyCandidates = buildInvoicePayCurrencyCandidates(
    payload.payCurrency,
  );
  const candidates = NOWPAYMENTS_INVOICE_ALLOW_COIN_SELECTION
    ? [normalizePayCurrency(payload.payCurrency)]
    : filterSupportedCurrencies(payCurrencyCandidates, supportedCurrencies);
  const priceOptions = buildPriceOptions(
    payload.amount,
    payload.priceCurrency,
    supportedCurrencies,
  );

  if (!candidates.length || !priceOptions.length) {
    return null;
  }

  let lastErrorMessage = "unknown error";

  for (const priceOption of priceOptions) {
    for (const payCurrency of candidates) {
      let rateLimitAttempt = 0;

      while (true) {
        const invoiceBody: Record<string, any> = {
          price_amount: priceOption.amount,
          price_currency: priceOption.currency,
          order_id: payload.orderId,
          order_description: payload.description,
          ipn_callback_url: ipnCallbackUrl,
          success_url: payload.successUrl,
          cancel_url: payload.cancelUrl,
          is_fixed_rate: NOWPAYMENTS_INVOICE_FIXED_RATE,
        };

        // When true, let NOWPayments invoice UI show coin selection to user.
        if (!NOWPAYMENTS_INVOICE_ALLOW_COIN_SELECTION) {
          invoiceBody.pay_currency = payCurrency;
        }

        const response = await fetchWithTimeout(
          `${baseUrl}/invoice`,
          {
            method: "POST",
            headers: {
              "x-api-key": creds.apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(invoiceBody),
          },
          NOWPAYMENTS_HTTP_TIMEOUT_MS,
        );

        const data = (await readResponseBody(response)) as Record<string, any>;
        const isAppError =
          typeof data === "object" &&
          data !== null &&
          (data as any).status === false;

        if (response.ok && !isAppError) {
          return data;
        }

        const detailsRaw =
          typeof data === "string"
            ? data
            : String(
                (data as any)?.message ||
                  (data as any)?.code ||
                  JSON.stringify(data) ||
                  "",
              );

        lastErrorMessage = `NOWPayments invoice failed (${response.status}) [${priceOption.currency}->${payCurrency}|${priceOption.reason}]: ${detailsRaw}`;

        if (response.status === 429) {
          if (rateLimitAttempt >= NOWPAYMENTS_RATE_LIMIT_RETRIES) {
            break;
          }

          const retryAfterMs = getRetryAfterMs(response);
          const backoffMs =
            retryAfterMs ??
            NOWPAYMENTS_RATE_LIMIT_BACKOFF_MS * Math.pow(2, rateLimitAttempt);
          rateLimitAttempt += 1;
          await sleep(backoffMs);
          continue;
        }

        const details = detailsRaw.toLowerCase();
        const canRetryWithAnotherCurrency =
          details.includes("estimate") ||
          details.includes("rate") ||
          details.includes("pair") ||
          details.includes("unavailable") ||
          details.includes("temporarily unavailable") ||
          details.includes("try it in");

        const indicatesUnsupportedPriceCurrency =
          details.includes("currency") &&
          details.includes("was not found") &&
          details.includes(priceOption.currency);

        if (indicatesUnsupportedPriceCurrency) {
          break;
        }

        if (!canRetryWithAnotherCurrency) {
          break;
        }

        break;
      }
    }
  }

  console.warn(lastErrorMessage);
  return null;
};

const buildHostedRetryCurrencies = (selectedPayCurrency?: string): string[] => {
  const selected = normalizePayCurrency(selectedPayCurrency);
  return Array.from(
    new Set([
      DEFAULT_PAY_CURRENCY,
      ...NOWPAYMENTS_HOSTED_CHECKOUT_RETRY_PAY_CURRENCIES,
    ]),
  )
    .filter((currency) => currency !== selected)
    .slice(0, Math.max(0, NOWPAYMENTS_MAX_HOSTED_URL_RETRIES));
};

const buildInvoicePayCurrencyCandidates = (requested?: string): string[] => {
  const normalizedRequested = normalizePayCurrency(requested);

  // Invoice flow should be resilient even when the user selected one network
  // that is temporarily unavailable.
  const merged = [
    normalizedRequested,
    ...PAY_CURRENCY_FALLBACKS,
    ...NOWPAYMENTS_HOSTED_CHECKOUT_RETRY_PAY_CURRENCIES,
    ...NOWPAYMENTS_PREFERRED_PAY_CURRENCIES,
  ];

  return Array.from(new Set(merged)).slice(
    0,
    Math.max(1, NOWPAYMENTS_MAX_FALLBACK_PAY_CURRENCY_CANDIDATES + 2),
  );
};

const resolveInternalCryptoCheckoutUrl = (orderId: string): string => {
  const baseUrl = process.env.SERVER_URL || process.env.BASE_URL;
  if (!baseUrl) {
    throw new Error(
      "SERVER_URL is required to open crypto checkout instructions page",
    );
  }

  return buildAbsoluteUrl(
    baseUrl,
    `${APP_PATHS.checkoutBase}/${orderId}/crypto`,
  );
};

const hasCreatedAddressBasedPayment = (data: Record<string, any>): boolean => {
  const hasAddress =
    typeof data?.pay_address === "string" && data.pay_address.trim().length > 0;
  const hasPaymentId =
    typeof data?.payment_id === "number" ||
    (typeof data?.payment_id === "string" && data.payment_id.trim().length > 0);
  const hasPayAmount =
    typeof data?.pay_amount === "number" ||
    (typeof data?.pay_amount === "string" && data.pay_amount.trim().length > 0);

  return hasAddress && (hasPaymentId || hasPayAmount);
};

// Main gateway methods
const initiatePayment = async (
  payload: CryptoCreatePaymentPayload,
  creds: CryptoGatewayCredentials,
) => {
  const baseUrl = creds.baseUrl ?? DEFAULT_NOWPAYMENTS_BASE_URL;
  const ipnCallbackUrl = buildIpnCallbackUrl(creds);
  const supportedCurrencies = NOWPAYMENTS_ENABLE_CURRENCIES_PREFETCH
    ? await getSupportedCurrencies(baseUrl, creds.apiKey)
    : null;
  const candidates = filterSupportedCurrencies(
    buildInvoicePayCurrencyCandidates(payload.payCurrency),
    supportedCurrencies,
  );
  const priceOptions = buildPriceOptions(
    payload.amount,
    payload.priceCurrency,
    supportedCurrencies,
  );

  if (!candidates.length) {
    throw new Error(
      "No supported crypto pay currency is available for NOWPayments",
    );
  }

  if (!priceOptions.length) {
    throw new Error(
      "Unable to resolve a supported price currency for NOWPayments",
    );
  }

  try {
    let lastErrorMessage = "unknown error";

    for (const priceOption of priceOptions) {
      for (const payCurrency of candidates) {
        let rateLimitAttempt = 0;

        while (true) {
          const response = await fetchWithTimeout(
            `${baseUrl}/payment`,
            {
              method: "POST",
              headers: {
                "x-api-key": creds.apiKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                price_amount: priceOption.amount,
                price_currency: priceOption.currency,
                pay_currency: payCurrency,
                order_id: payload.orderId,
                order_description: payload.description,
                ipn_callback_url: ipnCallbackUrl,
              }),
            },
            NOWPAYMENTS_HTTP_TIMEOUT_MS,
          );

          const data = await readResponseBody(response);
          const isAppError =
            typeof data === "object" &&
            data !== null &&
            (data as any).status === false;

          if (response.ok && !isAppError) {
            return data;
          }

          const detailsRaw =
            typeof data === "string"
              ? data
              : String(
                  (data as any)?.message ||
                    (data as any)?.code ||
                    JSON.stringify(data) ||
                    "",
                );

          lastErrorMessage = `NOWPayments initiate failed (${response.status}) [${priceOption.currency}->${payCurrency}|${priceOption.reason}]: ${detailsRaw}`;

          if (response.status === 429) {
            if (rateLimitAttempt >= NOWPAYMENTS_RATE_LIMIT_RETRIES) {
              throw new Error(lastErrorMessage);
            }

            const retryAfterMs = getRetryAfterMs(response);
            const backoffMs =
              retryAfterMs ??
              NOWPAYMENTS_RATE_LIMIT_BACKOFF_MS * Math.pow(2, rateLimitAttempt);
            rateLimitAttempt += 1;
            await sleep(backoffMs);
            continue;
          }

          // Retry next pay_currency only for conversion/rate/pair issues.
          const details = detailsRaw.toLowerCase();
          const canRetryWithAnotherCurrency =
            details.includes("estimate") ||
            details.includes("rate") ||
            details.includes("pair") ||
            details.includes("unavailable") ||
            details.includes("temporarily unavailable") ||
            details.includes("try it in");

          const indicatesUnsupportedPriceCurrency =
            details.includes("currency") &&
            details.includes("was not found") &&
            details.includes(priceOption.currency);

          if (indicatesUnsupportedPriceCurrency) {
            // Stop trying pay_currency for this price_currency and move to next price option.
            break;
          }

          if (!canRetryWithAnotherCurrency) {
            throw new Error(lastErrorMessage);
          }

          break;
        }
      }
    }

    throw new Error(lastErrorMessage);
  } catch (error) {
    console.error("NOWPayments initiate error:", getErrorDetails(error));

    const errorDetails = getErrorDetails(error);

    if (errorDetails.includes("(429)")) {
      throw new Error(
        "NOWPayments rate limit reached. Please retry payment after a few seconds.",
      );
    }

    throw new Error(`NOWPayments initiate error: ${errorDetails}`);
  }
};

// Verify payment
const verifyPayment = async (
  payload: CryptoVerifyPaymentPayload,
  creds: CryptoGatewayCredentials,
) => {
  const baseUrl = creds.baseUrl ?? DEFAULT_NOWPAYMENTS_BASE_URL;

  try {
    const response = await fetchWithTimeout(
      `${baseUrl}/payment/${payload.paymentId}`,
      {
        method: "GET",
        headers: {
          "x-api-key": creds.apiKey,
        },
      },
      NOWPAYMENTS_HTTP_TIMEOUT_MS,
    );

    const data = await readResponseBody(response);
    if (!response.ok) {
      throw new Error(
        `NOWPayments verify failed (${response.status}): ${JSON.stringify(data)}`,
      );
    }

    return data;
  } catch (error) {
    console.error("NOWPayments verify error:", getErrorDetails(error));
    throw new Error("Payment verification failed");
  }
};

export const refundPayment = async () => {
  throw new Error("Refund not supported yet for crypto");
};

// Validation methods for gateway config
export const createCryptoGateway = (
  creds: CryptoGatewayCredentials,
): IPaymentGateway => {
  const createPayment: IPaymentGateway["createPayment"] = async (
    payload: CryptoCreatePaymentPayload,
  ) => {
    const selectedPayCurrency = normalizePayCurrency(payload.payCurrency);
    let gatewayUrl = "";

    if (NOWPAYMENTS_PREFER_INVOICE) {
      const invoiceData = await initiateHostedInvoice(payload, creds);
      if (invoiceData) {
        try {
          gatewayUrl = resolveGatewayUrl(invoiceData);
          return {
            success: true,
            gatewayUrl,
            data: invoiceData,
          };
        } catch {
          // Keep legacy create-payment fallback below.
        }
      }
    }

    const data = (await initiatePayment(payload, creds)) as Record<string, any>;

    try {
      gatewayUrl = resolveGatewayUrl(data);
    } catch {
      // NOWPayments can legitimately create address-based payments without
      // hosted invoice/payment URLs. Treat these as valid created payments.
      if (hasCreatedAddressBasedPayment(data)) {
        gatewayUrl = resolveInternalCryptoCheckoutUrl(payload.orderId);
        return {
          success: true,
          gatewayUrl,
          data,
        };
      }

      // Try once with hosted-checkout-friendly currencies before failing.
      const retryCurrencies = buildHostedRetryCurrencies(payload.payCurrency);

      for (const retryCurrency of retryCurrencies) {
        const retryPayload: CryptoCreatePaymentPayload = {
          ...payload,
          payCurrency: retryCurrency,
        };

        try {
          const retryData = (await initiatePayment(
            retryPayload,
            creds,
          )) as Record<string, any>;
          gatewayUrl = resolveGatewayUrl(retryData);

          return {
            success: true,
            gatewayUrl,
            data: retryData,
          };
        } catch {
          // Continue to next retry currency.
        }
      }

      // Address-based response: route user to local instructions page.
      if (
        NOWPAYMENTS_ALLOW_ADDRESS_FALLBACK &&
        typeof data?.pay_address === "string" &&
        data.pay_address.trim()
      ) {
        gatewayUrl = resolveInternalCryptoCheckoutUrl(payload.orderId);
      } else {
        throw new Error(
          `NOWPayments did not return a hosted checkout URL for ${selectedPayCurrency.toUpperCase()}. Please choose another crypto option.`,
        );
      }
    }

    return {
      success: true,
      gatewayUrl,
      data,
    };
  };

  const verify: IPaymentGateway["verifyPayment"] = async (
    payload: CryptoVerifyPaymentPayload,
  ) => {
    const data = await verifyPayment(payload, creds);
    return { success: true, data };
  };

  return {
    createPayment,
    verifyPayment: verify,
  };
};
