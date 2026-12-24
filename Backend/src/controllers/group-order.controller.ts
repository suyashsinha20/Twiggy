import type { Request, Response } from "express";
import {
  AddGroupOrderItem,
  CancelGroupOrder,
  CheckoutGroupOrder,
  CreateGroupOrder,
  GetGroupOrder,
  GroupOrderError,
  JoinGroupOrder,
  LockGroupOrder,
  RemoveGroupOrderItem,
} from "../services/group-order.service.js";
import {
  addGroupItemSchema,
  checkoutGroupOrderSchema,
  createGroupOrderSchema,
  joinGroupOrderSchema,
} from "../validators/group-order.validator.js";

const handleGroupError = (res: Response, error: unknown, context: string) => {
  if (error instanceof GroupOrderError) {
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

export const createGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const validation = createGroupOrderSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues,
      });
    }
    const group = await CreateGroupOrder(
      req.userId,
      validation.data.restaurantId,
    );
    return res.status(201).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Create Group Order Error");
  }
};

export const joinGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const validation = joinGroupOrderSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues,
      });
    }
    const group = await JoinGroupOrder(req.userId, validation.data.inviteCode);
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Join Group Order Error");
  }
};

export const getGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const group = await GetGroupOrder(
      req.userId,
      String(req.params.groupId ?? "").trim(),
    );
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Get Group Order Error");
  }
};

export const addGroupOrderItem = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const validation = addGroupItemSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues,
      });
    }
    const group = await AddGroupOrderItem(
      req.userId,
      String(req.params.groupId ?? "").trim(),
      validation.data.dishId,
      validation.data.quantity,
    );
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Add Group Item Error");
  }
};

export const removeGroupOrderItem = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const group = await RemoveGroupOrderItem(
      req.userId,
      String(req.params.groupId ?? "").trim(),
      String(req.params.dishId ?? "").trim(),
    );
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Remove Group Item Error");
  }
};

export const lockGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const group = await LockGroupOrder(
      req.userId,
      String(req.params.groupId ?? "").trim(),
    );
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Lock Group Order Error");
  }
};

export const cancelGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const group = await CancelGroupOrder(
      req.userId,
      String(req.params.groupId ?? "").trim(),
    );
    return res.status(200).json({ success: true, data: group });
  } catch (error) {
    return handleGroupError(res, error, "Cancel Group Order Error");
  }
};

export const checkoutGroupOrder = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const validation = checkoutGroupOrderSchema.safeParse(req.body ?? {});
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues,
      });
    }
    const result = await CheckoutGroupOrder(
      req.userId,
      String(req.params.groupId ?? "").trim(),
      validation.data.addressId,
    );
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return handleGroupError(res, error, "Checkout Group Order Error");
  }
};
