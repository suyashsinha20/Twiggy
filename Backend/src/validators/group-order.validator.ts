import mongoose from "mongoose";
import { z } from "zod";

export const createGroupOrderSchema = z
  .object({
    restaurantId: z.string().trim().min(1, "Restaurant ID is required"),
  })
  .strict();

export const joinGroupOrderSchema = z
  .object({
    inviteCode: z.string().trim().min(4, "Invite code is required").toUpperCase(),
  })
  .strict();

export const addGroupItemSchema = z
  .object({
    dishId: z.string().trim().min(1, "Dish ID is required"),
    quantity: z.number().int().min(1, "Quantity must be at least 1"),
  })
  .strict();

export const checkoutGroupOrderSchema = z
  .object({
    addressId: z
      .string()
      .trim()
      .refine((val) => mongoose.Types.ObjectId.isValid(val), {
        message: "Invalid address ID",
      })
      .optional(),
  })
  .strict();
