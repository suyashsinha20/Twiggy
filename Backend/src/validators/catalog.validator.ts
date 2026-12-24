import { z } from "zod";

const booleanQuerySchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const restaurantQuerySchema = z.object({
  city: z.string().trim().min(1).optional(),
  cuisine: z.string().trim().min(1).optional(),
  is_open: booleanQuerySchema.optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  price_band: z.coerce.number().int().min(1).max(4).optional(),
});

export const dishQuerySchema = z.object({
  restaurant_id: z.string().trim().min(1).optional(),
  veg_type: z.enum(["veg", "egg", "nonveg"]).optional(),
  jain_friendly: booleanQuerySchema.optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  spice_level: z.coerce.number().int().min(1).max(5).optional(),
  excludeAllergens: z
    .string()
    .transform((val) =>
      val
        .split(",")
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
    )
    .optional(),
});
