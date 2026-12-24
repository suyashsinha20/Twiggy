import mongoose from "mongoose";
import type { Request, Response } from "express";
import {
  GetUserNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
  NotificationError,
} from "../services/notification.service.js";

const handleNotificationError = (
  res: Response,
  error: unknown,
  context: string,
) => {
  if (error instanceof NotificationError) {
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

export const getNotifications = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const unreadOnly = req.query.unreadOnly === "true";
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;

    const { notifications, pagination } = await GetUserNotifications(
      req.userId,
      { unreadOnly, page, limit },
    );

    return res.status(200).json({
      success: true,
      count: notifications.length,
      pagination,
      data: notifications,
    });
  } catch (error) {
    return handleNotificationError(res, error, "Get Notifications Error");
  }
};

export const markNotificationRead = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const id = String(req.params.id ?? "").trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const notification = await MarkNotificationRead(req.userId, id);

    return res.status(200).json({
      success: true,
      data: notification,
    });
  } catch (error) {
    return handleNotificationError(res, error, "Mark Notification Read Error");
  }
};

export const markAllNotificationsRead = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await MarkAllNotificationsRead(req.userId);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleNotificationError(
      res,
      error,
      "Mark All Notifications Read Error",
    );
  }
};
