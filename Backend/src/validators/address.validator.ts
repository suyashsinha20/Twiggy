import mongoose from "mongoose";
import { z } from "zod";

const labelSchema = z.enum(["Home", "Work", "Other"]);

const pincodeSchema = z
  .string()
  .trim()
  .regex(
    /^[1-9][0-9]{5}$/,
    "Invalid Indian PIN code (must be 6 digits and cannot start with 0)",
  );

export const createAddressSchema = z
  .object({
    label: labelSchema.default("Home"),
    street: z.string().trim().min(1, "Street is required"),
    area: z.string().trim().min(1, "Area is required"),
    city: z.string().trim().min(1, "City is required"),
    state: z.string().trim().min(1, "State is required"),
    pincode: pincodeSchema,
    landmark: z.string().trim().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export type CreateAddressInput = z.infer<typeof createAddressSchema>;

export const updateAddressSchema = z
  .object({
    label: labelSchema.optional(),
    street: z.string().trim().min(1, "Street cannot be empty").optional(),
    area: z.string().trim().min(1, "Area cannot be empty").optional(),
    city: z.string().trim().min(1, "City cannot be empty").optional(),
    state: z.string().trim().min(1, "State cannot be empty").optional(),
    pincode: pincodeSchema.optional(),
    landmark: z.string().trim().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided",
  );

export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;

export const addressIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), {
      message: "Invalid address ID",
    }),
});
