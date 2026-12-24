import type { Request, Response } from "express";
import {
  AddToCart,
  CartError,
  ClearCart,
  GetCart,
  RemoveCartItem,
  UpdateCartItem,
} from "../services/cart.service.js";
import {
  addToCartSchema,
  dishIdParamSchema,
  updateCartItemSchema,
} from "../validators/cart.validator.js";

const handleCartError = (res: Response, error: unknown, context: string) => {
  if (error instanceof CartError) {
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

export const addToCart = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const validation = addToCartSchema.safeParse(req.body);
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

    const cart = await AddToCart(
      req.userId,
      validation.data.dishId,
      validation.data.quantity,
    );

    return res.status(200).json({
      success: true,
      message: "Item added to cart",
      data: cart,
    });
  } catch (error) {
    return handleCartError(res, error, "Add To Cart Error");
  }
};

export const getCart = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const cart = await GetCart(req.userId);

    return res.status(200).json({
      success: true,
      data: cart,
    });
  } catch (error) {
    return handleCartError(res, error, "Get Cart Error");
  }
};

export const updateCartItem = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = dishIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid dish ID",
        errors: paramValidation.error.issues,
      });
    }

    const bodyValidation = updateCartItemSchema.safeParse(req.body);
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

    const cart = await UpdateCartItem(
      req.userId,
      paramValidation.data.dishId,
      bodyValidation.data.quantity,
    );

    return res.status(200).json({
      success: true,
      message: "Cart item updated",
      data: cart,
    });
  } catch (error) {
    return handleCartError(res, error, "Update Cart Item Error");
  }
};

export const removeCartItem = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = dishIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid dish ID",
        errors: paramValidation.error.issues,
      });
    }

    const cart = await RemoveCartItem(req.userId, paramValidation.data.dishId);

    return res.status(200).json({
      success: true,
      message: "Item removed from cart",
      data: cart,
    });
  } catch (error) {
    return handleCartError(res, error, "Remove Cart Item Error");
  }
};

export const clearCart = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const cart = await ClearCart(req.userId);

    return res.status(200).json({
      success: true,
      message: "Cart cleared",
      data: cart,
    });
  } catch (error) {
    return handleCartError(res, error, "Clear Cart Error");
  }
};
