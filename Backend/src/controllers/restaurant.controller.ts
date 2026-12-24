import { Request, Response } from "express";

import {
  GetAllRestaurants,
  GetRestaurantById,
  GetRestaurantMenu,
} from "../services/restaurant.service.js";
import { restaurantQuerySchema } from "../validators/catalog.validator.js";

// 1. Get all restaurants
export const getAllRestaurants = async (req: Request, res: Response) => {
  try {
    const validation = restaurantQuerySchema.safeParse(req.query);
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

    const restaurants = await GetAllRestaurants(validation.data);

    return res.status(200).json({
      success: true,
      count: restaurants.length,
      data: restaurants,
    });
  } catch (error) {
    console.error("Get Restaurants Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch restaurants",
    });
  }
};

// 2. Get restaurant by ID
export const getRestaurantById = async (req: Request, res: Response) => {
  try {
    const restaurant = await GetRestaurantById(req.params.id as string);

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: restaurant,
    });
  } catch (error) {
    console.error("Get Restaurant Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch restaurant",
    });
  }
};

// 3. Get restaurant menu
export const getRestaurantMenu = async (req: Request, res: Response) => {
  try {
    const menu = await GetRestaurantMenu(req.params.id as string);

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: menu,
    });
  } catch (error) {
    console.error("Get Restaurant Menu Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch restaurant menu",
    });
  }
};
