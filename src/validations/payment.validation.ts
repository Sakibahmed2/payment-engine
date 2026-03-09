import { z } from "zod";

export const createPaymentZodSchema = z.object({
  amount: z
    .number({ error: "Amount is required and must be a number" })
    .positive({ message: "Amount must be a positive number" }),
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
