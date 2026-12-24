import type { Request, Response } from "express";
import {
  CreateReview,
  DeleteReview,
  GetDishReviews,
  GetRestaurantReviews,
  ReviewError,
  UpdateReview,
} from "../services/review.service.js";
import {
  createReviewSchema,
  reviewIdParamSchema,
  updateReviewSchema,
} from "../validators/review.validator.js";

const handleReviewError = (res: Response, error: unknown, context: string) => {
  if (error instanceof ReviewError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  console.error(`${context}:`, error);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export const createReview = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const validation = createReviewSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const review = await CreateReview(req.userId, validation.data);

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      data: review,
    });
  } catch (error) {
    return handleReviewError(res, error, "Create Review Error");
  }
};

export const getRestaurantReviews = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Restaurant ID is required",
      });
    }

    const reviews = await GetRestaurantReviews(id);

    return res.status(200).json({
      success: true,
      count: reviews.length,
      data: reviews,
    });
  } catch (error) {
    return handleReviewError(res, error, "Get Restaurant Reviews Error");
  }
};

export const getDishReviews = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Dish ID is required",
      });
    }

    const reviews = await GetDishReviews(id);

    return res.status(200).json({
      success: true,
      count: reviews.length,
      data: reviews,
    });
  } catch (error) {
    return handleReviewError(res, error, "Get Dish Reviews Error");
  }
};

export const updateReview = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = reviewIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid review ID",
        errors: paramValidation.error.issues,
      });
    }

    const bodyValidation = updateReviewSchema.safeParse(req.body);
    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: bodyValidation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const review = await UpdateReview(
      req.userId,
      paramValidation.data.id,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      message: "Review updated successfully",
      data: review,
    });
  } catch (error) {
    return handleReviewError(res, error, "Update Review Error");
  }
};

export const deleteReview = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = reviewIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid review ID",
        errors: paramValidation.error.issues,
      });
    }

    const result = await DeleteReview(req.userId, paramValidation.data.id);

    return res.status(200).json({
      success: true,
      message: "Review deleted successfully",
      data: result,
    });
  } catch (error) {
    return handleReviewError(res, error, "Delete Review Error");
  }
};
