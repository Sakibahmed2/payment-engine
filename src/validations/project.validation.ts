import { z } from "zod";

export const createProjectZodSchema = z.object({
  projectName: z
    .string()
    .trim()
    .min(1, { message: "Project name is required" }),

  sslStoreId: z.string().trim().min(1, { message: "SSL store ID is required" }),
  sslStorePass: z
    .string()
    .trim()
    .min(1, { message: "SSL store password is required" }),

  sslPaymentApi: z
    .string()
    .trim()
    .url({ message: "SSL payment API must be a valid URL" }),

  sslValidationApi: z
    .string()
    .trim()
    .url({ message: "SSL validation API must be a valid URL" }),

  successUrl: z
    .string()
    .trim()
    .url({ message: "Success URL must be a valid URL" }),
  failUrl: z.string().trim().url({ message: "Fail URL must be a valid URL" }),
  cancelUrl: z
    .string()
    .trim()
    .url({ message: "Cancel URL must be a valid URL" }),
});
