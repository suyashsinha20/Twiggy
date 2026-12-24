import { Request, Response } from "express";
import { SearchDishes } from "../services/dish.service.js";
import { dishQuerySchema } from "../validators/catalog.validator.js";

export const searchDishes = async (req: Request, res: Response) => {
  try {
    const validation = dishQuerySchema.safeParse(req.query);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const dishes = await SearchDishes(validation.data);

    return res.status(200).json({
      success: true,
      count: dishes.length,
      data: dishes,
    });
  } catch (error) {
    console.error("Search Dishes Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search dishes",
    });
  }
};
