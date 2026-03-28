const normalizePath = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "/";
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/{2,}/g, "/");
};

const normalizeBaseUrl = (value: string): string => {
  return value.trim().replace(/\/+$/, "");
};

export const APP_PATHS = {
  apiV1: "/api/v1",
  auth: "/api/v1/auth",
  projects: "/api/v1/projects",
  paymentBase: "/api/v1/payment",
  paymentSuccess: "/api/v1/payment/success",
  paymentFail: "/api/v1/payment/fail",
  paymentCancel: "/api/v1/payment/cancel",
  paymentBkashCallback: "/api/v1/payment/bkash/callback",
  paymentStripeWebhook: "/api/v1/payment/stripe/webhook",
  paymentNowpaymentsWebhook: "/api/v1/payment/webhook/nowpayments",
  checkoutBase: "/checkout",
} as const;

export const buildAbsoluteUrl = (baseUrl: string, path: string): string => {
  return `${normalizeBaseUrl(baseUrl)}${normalizePath(path)}`;
};
