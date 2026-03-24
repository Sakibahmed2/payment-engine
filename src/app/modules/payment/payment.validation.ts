import { z } from "zod";
import { PAYMENT_GATEWAY_NAMES } from "../transaction/transaction.interface";

export const createPaymentZodSchema = z.object({
  gateway: z
    .enum(PAYMENT_GATEWAY_NAMES, {
      error: `Gateway must be one of: ${PAYMENT_GATEWAY_NAMES.join(", ")}`,
    })
    .optional(),
  transactionId: z.string().trim().min(1).optional(),
  amount: z
    .number({ error: "Amount is required and must be a number" })
    .positive({ message: "Amount must be a positive number" }),
  currency: z.string().trim().min(1).optional().default("BDT"),
  customerName: z
    .string({ error: "Customer name is required" })
    .trim()
    .min(1, { message: "Customer name is required" }),
  customerEmail: z
    .string({ error: "Customer email is required" })
    .trim()
    .email({ message: "Invalid email address" }),
  customerPhone: z
    .string({ error: "Customer phone is required" })
    .trim()
    .min(1, { message: "Customer phone is required" }),
});

export type CreatePaymentInput = z.infer<typeof createPaymentZodSchema>;
