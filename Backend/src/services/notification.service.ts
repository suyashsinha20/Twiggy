import Notification, {
  INotification,
  NotificationType,
} from "../models/notification.model.js";

export class NotificationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "NotificationError";
    this.statusCode = statusCode;
  }
}

const formatNotification = (doc: INotification | any) => {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    ...(doc.orderId !== undefined ? { orderId: doc.orderId } : {}),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    isRead: Boolean(doc.isRead),
    createdAt: doc.createdAt,
  };
};

export const CreateNotification = async (input: {
  userId: string;
  orderId?: string;
  type: NotificationType;
  title: string;
  message: string;
}) => {
  const notification = await Notification.create({
    userId: input.userId,
    ...(input.orderId ? { orderId: input.orderId } : {}),
    type: input.type,
    title: input.title,
    message: input.message,
    isRead: false,
  });

  return formatNotification(notification);
};

export const GetUserNotifications = async (
  userId: string,
  options: { unreadOnly?: boolean; page?: number; limit?: number } = {},
) => {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(50, Math.max(1, options.limit ?? 20));
  const filter: Record<string, any> = { userId };

  if (options.unreadOnly) {
    filter.isRead = false;
  }

  const [total, items] = await Promise.all([
    Notification.countDocuments(filter),
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  return {
    notifications: items.map(formatNotification),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const MarkNotificationRead = async (
  userId: string,
  notificationId: string,
) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { isRead: true } },
    { returnDocument: "after" },
  );

  if (!notification) {
    throw new NotificationError("Notification not found", 404);
  }

  return formatNotification(notification);
};

export const MarkAllNotificationsRead = async (userId: string) => {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true } },
  );

  return { modifiedCount: result.modifiedCount };
};
