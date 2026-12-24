import mongoose from "mongoose";
import { z } from "zod";

export const createReviewSchema = z
  .object({
    orderId: z.string().trim().min(1, "Order ID is required"),
    restaurantId: z.string().trim().min(1, "Restaurant ID is required").optional(),
    dishId: z.string().trim().min(1, "Dish ID cannot be empty").optional(),
    rating: z
      .number()
      .min(1, "Rating must be between 1 and 5")
      .max(5, "Rating must be between 1 and 5"),
    comment: z
      .string()
      .trim()
      .max(1000, "Comment cannot exceed 1000 characters")
      .default(""),
  })
  .strict();

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const updateReviewSchema = z
  .object({
    rating: z.number().min(1).max(5).optional(),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided",
  );

export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;

export const reviewIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), {
      message: "Invalid review ID",
    }),
});
