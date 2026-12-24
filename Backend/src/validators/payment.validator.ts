import { z } from "zod";

export const createPaymentSchema = z
  .object({
    orderId: z.string().trim().min(1, "Order ID is required"),
  })
  .strict();

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const verifyPaymentSchema = z
  .object({
    orderId: z.string().trim().min(1, "Order ID is required"),
    providerOrderId: z.string().trim().min(1, "Provider order ID is required"),
    providerPaymentId: z
      .string()
      .trim()
      .min(1, "Provider payment ID is required"),
    signature: z.string().trim().min(1, "Payment signature is required"),
  })
  .strict();

export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;

export const paymentIdParamSchema = z.object({
  paymentId: z.string().trim().min(1, "Payment ID is required"),
});
