import { z } from "zod";
import { TypeOf } from "zod/v3";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must contain at least 2 characters"),
  email: z.string().trim().email("Invalid email address").toLowerCase(),
  password: z.string().min(8, "Password must contain at least 8 characters"),
  address: z.object({
    street: z.string().trim().min(1),
    area: z.string().trim().min(1),
    city: z.string().trim().min(1),
    state: z.string().trim().min(1),
    pincode: z.string().regex(/^[0-9]{6}$/),
    landmark: z.string().trim().optional(),
  }),
  dietaryPreference: z.enum(["veg", "nonveg", "jain"]).default("veg"),

  allergens: z.array(z.string().trim().min(1)).default([]),

  defaultBudget: z.number().positive().default(300),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Invalid email").toLowerCase(),

  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;
