import mongoose from "mongoose";
import { z } from "zod";
import { ORDER_STATUSES } from "../models/order.model.js";

export const checkoutSchema = z
  .object({
    addressId: z
      .string()
      .trim()
      .refine((val) => mongoose.Types.ObjectId.isValid(val), {
        message: "Invalid address ID",
      })
      .optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(1, "Idempotency key cannot be empty")
      .max(128, "Idempotency key is too long")
      .optional(),
  })
  .strict();

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const orderIdParamSchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required"),
});

export const orderHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
  startDate: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Invalid startDate",
    })
    .optional(),
  endDate: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Invalid endDate",
    })
    .optional(),
});

export type OrderHistoryQuery = z.infer<typeof orderHistoryQuerySchema>;
