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

  successBackendUrl: z
    .string()
    .trim()
    .url({ message: "Success backend URL must be a valid URL" }),
  failBackendUrl: z
    .string()
    .trim()
    .url({ message: "Fail backend URL must be a valid URL" }),
  cancelBackendUrl: z
    .string()
    .trim()
    .url({ message: "Cancel backend URL must be a valid URL" }),

  successFrontendUrl: z
    .string()
    .trim()
    .url({ message: "Success frontend URL must be a valid URL" }),
  failFrontendUrl: z
    .string()
    .trim()
    .url({ message: "Fail frontend URL must be a valid URL" }),
  cancelFrontendUrl: z
    .string()
    .trim()
    .url({ message: "Cancel frontend URL must be a valid URL" }),
});
