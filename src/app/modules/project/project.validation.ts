import { z } from "zod";

export const createProjectZodSchema = z
  .object({
    projectName: z
      .string()
      .trim()
      .min(1, { message: "Project name is required" }),

    // New scalable gateway config
    gateways: z
      .object({
        sslcommerz: z
          .object({
            enabled: z.boolean().optional(),
            storeId: z.string().trim().min(1).optional(),
            storePass: z.string().trim().min(1).optional(),
            paymentApi: z.string().trim().url().optional(),
            validationApi: z.string().trim().url().optional(),
          })
          .optional(),
        bkash: z
          .object({
            enabled: z.boolean().optional(),
            appKey: z.string().trim().min(1).optional(),
            appSecret: z.string().trim().min(1).optional(),
            username: z.string().trim().min(1).optional(),
            password: z.string().trim().min(1).optional(),
            callbackUrl: z.string().trim().url().optional(),
          })
          .optional(),
        stripe: z
          .object({
            enabled: z.boolean().optional(),
            secretKey: z.string().trim().min(1).optional(),
            webhookSecret: z.string().trim().min(1).optional(),
          })
          .optional(),
        crypto: z
          .object({
            enabled: z.boolean().optional(),
            apiUrl: z.string().trim().url().optional(),
            apiKey: z.string().trim().min(1).optional(),
            publicKey: z.string().trim().min(1).optional(),
            ipnKey: z.string().trim().min(1).optional(),
          })
          .optional(),
        manual: z
          .object({
            enabled: z.boolean().optional(),
            displayName: z.string().trim().min(1).optional(),
            qrImageUrl: z.string().trim().url().optional(),
            qrImageUrls: z.array(z.string().trim().url()).optional(),
            walletNumber: z.string().trim().min(1).optional(),
            bankName: z.string().trim().min(1).optional(),
            bankAccountNo: z.string().trim().min(1).optional(),
            routingNo: z.string().trim().min(1).optional(),
            instructions: z.string().trim().min(1).optional(),
            paymentInfo: z.string().trim().min(1).optional(),
          })
          .optional(),
      })
      .optional(),

    // Legacy SSLCommerz fields (backward compatible)
    sslStoreId: z.string().trim().min(1).optional(),
    sslStorePass: z.string().trim().min(1).optional(),
    sslPaymentApi: z
      .string()
      .trim()
      .url({ message: "SSL payment API must be a valid URL" })
      .optional(),
    sslValidationApi: z
      .string()
      .trim()
      .url({ message: "SSL validation API must be a valid URL" })
      .optional(),

    // Frontend redirect URLs
    successUrl: z
      .string()
      .trim()
      .url({ message: "Success URL must be a valid URL" }),
    failUrl: z.string().trim().url({ message: "Fail URL must be a valid URL" }),
    cancelUrl: z
      .string()
      .trim()
      .url({ message: "Cancel URL must be a valid URL" }),
  })
  .superRefine((data, ctx) => {
    const sslFromLegacy =
      !!data.sslStoreId ||
      !!data.sslStorePass ||
      !!data.sslPaymentApi ||
      !!data.sslValidationApi;

    const sslEnabled =
      data.gateways?.sslcommerz?.enabled === true || sslFromLegacy;
    const bkashEnabled = data.gateways?.bkash?.enabled === true;
    const stripeEnabled = data.gateways?.stripe?.enabled === true;
    const cryptoEnabled = data.gateways?.crypto?.enabled === true;
    const manualEnabled = data.gateways?.manual?.enabled === true;

    if (
      !sslEnabled &&
      !bkashEnabled &&
      !stripeEnabled &&
      !cryptoEnabled &&
      !manualEnabled
    ) {
      ctx.addIssue({
        code: "custom",
        message: "At least one payment gateway must be enabled",
        path: ["gateways"],
      });
    }

    if (sslEnabled) {
      const cfg = data.gateways?.sslcommerz;
      const storeId = cfg?.storeId ?? data.sslStoreId;
      const storePass = cfg?.storePass ?? data.sslStorePass;
      const paymentApi = cfg?.paymentApi ?? data.sslPaymentApi;
      const validationApi = cfg?.validationApi ?? data.sslValidationApi;

      if (!storeId)
        ctx.addIssue({
          code: "custom",
          message: "SSL store ID is required when sslcommerz is enabled",
          path: ["gateways", "sslcommerz", "storeId"],
        });
      if (!storePass)
        ctx.addIssue({
          code: "custom",
          message: "SSL store password is required when sslcommerz is enabled",
          path: ["gateways", "sslcommerz", "storePass"],
        });
      if (!paymentApi)
        ctx.addIssue({
          code: "custom",
          message: "SSL payment API is required when sslcommerz is enabled",
          path: ["gateways", "sslcommerz", "paymentApi"],
        });
      if (!validationApi)
        ctx.addIssue({
          code: "custom",
          message: "SSL validation API is required when sslcommerz is enabled",
          path: ["gateways", "sslcommerz", "validationApi"],
        });
    }

    if (bkashEnabled) {
      const cfg = data.gateways?.bkash;
      if (!cfg?.appKey)
        ctx.addIssue({
          code: "custom",
          message: "bKash appKey is required when bkash is enabled",
          path: ["gateways", "bkash", "appKey"],
        });
      if (!cfg?.appSecret)
        ctx.addIssue({
          code: "custom",
          message: "bKash appSecret is required when bkash is enabled",
          path: ["gateways", "bkash", "appSecret"],
        });
      if (!cfg?.username)
        ctx.addIssue({
          code: "custom",
          message: "bKash username is required when bkash is enabled",
          path: ["gateways", "bkash", "username"],
        });
      if (!cfg?.password)
        ctx.addIssue({
          code: "custom",
          message: "bKash password is required when bkash is enabled",
          path: ["gateways", "bkash", "password"],
        });
      // callbackUrl is optional (defaults to engine callback)
    }

    if (stripeEnabled) {
      const cfg = data.gateways?.stripe;
      if (!cfg?.secretKey)
        ctx.addIssue({
          code: "custom",
          message: "Stripe secretKey is required when stripe is enabled",
          path: ["gateways", "stripe", "secretKey"],
        });
      // webhookSecret is optional but recommended
    }

    if (cryptoEnabled) {
      const cfg = data.gateways?.crypto;
      if (!cfg?.apiKey && !process.env.NOWPAYMENTS_API_KEY) {
        ctx.addIssue({
          code: "custom",
          message:
            "Crypto apiKey is required when crypto is enabled (or set NOWPAYMENTS_API_KEY in env)",
          path: ["gateways", "crypto", "apiKey"],
        });
      }
      if (cfg?.apiUrl && !cfg.apiUrl.startsWith("http")) {
        ctx.addIssue({
          code: "custom",
          message: "Crypto apiUrl must be a valid URL",
          path: ["gateways", "crypto", "apiUrl"],
        });
      }
    }
  });
