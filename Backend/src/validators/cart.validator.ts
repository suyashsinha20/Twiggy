import { z } from "zod";

export const addToCartSchema = z
  .object({
    dishId: z.string().trim().min(1, "Dish ID is required"),
    quantity: z
      .number()
      .int("Quantity must be a positive integer")
      .min(1, "Quantity must be at least 1"),
  })
  .strict();

export type AddToCartInput = z.infer<typeof addToCartSchema>;

export const updateCartItemSchema = z
  .object({
    quantity: z
      .number()
      .int("Quantity must be a positive integer")
      .min(1, "Quantity must be at least 1"),
  })
  .strict();

export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

export const dishIdParamSchema = z.object({
  dishId: z.string().trim().min(1, "Dish ID is required"),
});
