import type { Request, Response } from "express";
import {
  CancelOrder,
  CheckoutOrder,
  GetOrderById,
  GetOrderStatus,
  GetUserOrders,
  GetUserOrderStats,
  OrderError,
  ReorderToCart,
} from "../services/order.service.js";
import {
  checkoutSchema,
  orderHistoryQuerySchema,
  orderIdParamSchema,
} from "../validators/order.validator.js";

const handleOrderError = (res: Response, error: unknown, context: string) => {
  if (error instanceof OrderError) {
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

export const checkoutOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const headerKey = req.header("idempotency-key")?.trim();
    const rawBody =
      req.body && typeof req.body === "object" ? { ...req.body } : {};

    if (!rawBody.idempotencyKey && headerKey) {
      rawBody.idempotencyKey = headerKey;
    }

    const validation = checkoutSchema.safeParse(rawBody);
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

    const { order, isDuplicate } = await CheckoutOrder(
      req.userId,
      validation.data,
    );

    return res.status(isDuplicate ? 200 : 201).json({
      success: true,
      message: isDuplicate
        ? "Order already placed for this idempotency key"
        : "Order placed successfully",
      data: order,
    });
  } catch (error) {
    return handleOrderError(res, error, "Checkout Order Error");
  }
};

export const getOrders = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const queryValidation = orderHistoryQuerySchema.safeParse(req.query);
    if (!queryValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: queryValidation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { orders, pagination } = await GetUserOrders(
      req.userId,
      queryValidation.data,
    );

    return res.status(200).json({
      success: true,
      count: orders.length,
      pagination,
      data: orders,
    });
  } catch (error) {
    return handleOrderError(res, error, "Get Orders Error");
  }
};

export const getOrderStats = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const stats = await GetUserOrderStats(req.userId);

    return res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    return handleOrderError(res, error, "Get Order Stats Error");
  }
};

export const reorderOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = orderIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
        errors: paramValidation.error.issues,
      });
    }

    const cart = await ReorderToCart(req.userId, paramValidation.data.orderId);

    return res.status(200).json({
      success: true,
      message: "Order items re-added to cart",
      data: cart,
    });
  } catch (error) {
    return handleOrderError(res, error, "Reorder Error");
  }
};

export const getOrderById = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = orderIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
        errors: paramValidation.error.issues,
      });
    }

    const order = await GetOrderById(req.userId, paramValidation.data.orderId);

    return res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    return handleOrderError(res, error, "Get Order By ID Error");
  }
};

export const cancelOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = orderIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
        errors: paramValidation.error.issues,
      });
    }

    const order = await CancelOrder(req.userId, paramValidation.data.orderId);

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
      data: order,
    });
  } catch (error) {
    return handleOrderError(res, error, "Cancel Order Error");
  }
};

export const getOrderStatus = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = orderIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
        errors: paramValidation.error.issues,
      });
    }

    const status = await GetOrderStatus(
      req.userId,
      paramValidation.data.orderId,
    );

    return res.status(200).json({
      success: true,
      data: status,
    });
  } catch (error) {
    return handleOrderError(res, error, "Get Order Status Error");
  }
};
