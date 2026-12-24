import { z } from "zod";

const indianPincodeSchema = z
  .string()
  .trim()
  .regex(
    /^[1-9][0-9]{5}$/,
    "Invalid Indian PIN code (must be 6 digits and cannot start with 0)",
  );

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must contain at least 2 characters"),
  email: z.string().trim().email("Invalid email address").toLowerCase(),
  password: z.string().min(8, "Password must contain at least 8 characters"),
  address: z.object({
    street: z.string().trim().min(1),
    area: z.string().trim().min(1),
    city: z.string().trim().min(1),
    state: z.string().trim().min(1),
    pincode: indianPincodeSchema,
    landmark: z.string().trim().optional(),
  }),
  dietaryPreference: z.enum(["veg", "nonveg", "jain"]).default("veg"),

  allergens: z
    .array(z.string().trim().toLowerCase().min(1))
    .default([]),

  defaultBudget: z.number().positive().default(300),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Invalid email").toLowerCase(),

  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export const updateProfileSchema = z
  .object({
    name: z.string().min(2, "Min 2 letter word necessary").trim().optional(),
    address: z
      .object({
        street: z.string().min(1),
        area: z.string().min(1),
        city: z.string().min(1),
        state: z.string().min(1),
        pincode: indianPincodeSchema,
        landmark: z.string().optional(),
      })
      .optional(),
    dietaryPreference: z.enum(["veg", "nonveg", "jain"]).optional(),
    allergens: z.array(z.string().trim().toLowerCase().min(1)).optional(),
    defaultBudget: z
      .number()
      .min(1, "Budget must be greater than zero")
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided",
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
