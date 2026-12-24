import type { Request, Response } from "express";
import {
  GetPersonalizedDishes,
  GetPopularDishes,
  GetTrendingDishes,
} from "../services/recommendation.service.js";

export const getPopularDishes = async (req: Request, res: Response) => {
  try {
    const cuisine =
      typeof req.query.cuisine === "string" ? req.query.cuisine.trim() : undefined;
    const maxPrice =
      req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
    const limit =
      req.query.limit !== undefined ? Number(req.query.limit) : undefined;

    const data = await GetPopularDishes({ cuisine, maxPrice, limit });

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Popular Recommendations Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getTrendingDishes = async (req: Request, res: Response) => {
  try {
    const limit =
      req.query.limit !== undefined ? Number(req.query.limit) : undefined;

    const data = await GetTrendingDishes({ limit });

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Trending Recommendations Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getPersonalizedDishes = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const cuisine =
      typeof req.query.cuisine === "string" ? req.query.cuisine.trim() : undefined;
    const maxPrice =
      req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
    const limit =
      req.query.limit !== undefined ? Number(req.query.limit) : undefined;

    const data = await GetPersonalizedDishes(req.userId, {
      cuisine,
      maxPrice,
      limit,
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Personalized Recommendations Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
