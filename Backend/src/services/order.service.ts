import crypto from "node:crypto";
import mongoose from "mongoose";
import Address from "../models/address.model.js";
import Cart from "../models/cart.model.js";
import Dish from "../models/dish.model.js";
import Order, {
  IDeliveryAddress,
  IDeliveryEstimateSnapshot,
  IOrder,
  IOrderItem,
  OrderStatus,
  PaymentStatus,
} from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";
import { calculateDeliveryEstimate } from "./delivery.service.js";
import { CreateNotification } from "./notification.service.js";
import type {
  CheckoutInput,
  OrderHistoryQuery,
} from "../validators/order.validator.js";

const TAX_RATE = 0.05;

const CANCELLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "PLACED",
  "CONFIRMED",
]);

export class OrderError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "OrderError";
    this.statusCode = statusCode;
  }
}

export interface OrderResponse {
  orderId: string;
  userId: string;
  restaurantId: string;
  items: IOrderItem[];
  deliveryAddress: IDeliveryAddress;
  deliveryEstimate?: IDeliveryEstimateSnapshot;
  subtotal: number;
  deliveryFee: number;
  tax: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

const formatOrder = (order: IOrder | any): OrderResponse => {
  return {
    orderId: order.orderId,
    userId: order.userId.toString(),
    restaurantId: order.restaurantId,
    items: order.items.map((item: IOrderItem) => ({
      dishId: item.dishId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
    deliveryAddress: {
      street: order.deliveryAddress.street,
      area: order.deliveryAddress.area,
      city: order.deliveryAddress.city,
      state: order.deliveryAddress.state,
      pincode: order.deliveryAddress.pincode,
      ...(order.deliveryAddress.landmark !== undefined
        ? { landmark: order.deliveryAddress.landmark }
        : {}),
    },
    ...(order.deliveryEstimate
      ? {
          deliveryEstimate: {
            distanceKm: order.deliveryEstimate.distanceKm ?? null,
            prepMinutes: order.deliveryEstimate.prepMinutes,
            travelMinutes: order.deliveryEstimate.travelMinutes,
            estimatedDeliveryMinutes:
              order.deliveryEstimate.estimatedDeliveryMinutes,
            isEstimate: order.deliveryEstimate.isEstimate,
            estimateBasis: order.deliveryEstimate.estimateBasis,
          },
        }
      : {}),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    tax: order.tax,
    totalAmount: order.totalAmount,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

const generateOrderId = (): string => {
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `ORD-${Date.now()}-${randomPart}`;
};

const roundCurrency = (value: number): number => {
  return Math.round(value * 100) / 100;
};

const validateDietaryAndAllergens = (
  dietaryPreference: "veg" | "nonveg" | "jain",
  userAllergens: string[],
  dish: {
    name: string;
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    allergens: string[];
  },
): void => {
  if (dietaryPreference === "veg" && dish.veg_type !== "veg") {
    throw new OrderError(
      `Dish "${dish.name}" violates your vegetarian dietary preference`,
      400,
    );
  }

  if (
    dietaryPreference === "jain" &&
    (!dish.jain_friendly || dish.veg_type !== "veg")
  ) {
    throw new OrderError(`Dish "${dish.name}" is not Jain-friendly`, 400);
  }

  const normalizedUserAllergens = new Set(
    userAllergens.map((a) => a.trim().toLowerCase()).filter(Boolean),
  );

  const matchingAllergens = dish.allergens
    .map((a) => a.trim().toLowerCase())
    .filter((a) => normalizedUserAllergens.has(a));

  if (matchingAllergens.length > 0) {
    throw new OrderError(
      `Dish "${dish.name}" contains restricted allergens: ${matchingAllergens.join(", ")}`,
      400,
    );
  }
};

export const CheckoutOrder = async (
  userId: string,
  input: CheckoutInput,
): Promise<{ order: OrderResponse; isDuplicate: boolean }> => {
  if (input.idempotencyKey) {
    const existing = await Order.findOne({
      userId,
      idempotencyKey: input.idempotencyKey,
    }).lean();

    if (existing) {
      return { order: formatOrder(existing), isDuplicate: true };
    }
  }

  const session = await mongoose.startSession();

  try {
    let createdOrder: OrderResponse | null = null;

    await session.withTransaction(async () => {
      const user = await User.findById(userId)
        .select("dietaryPreference allergens isActive")
        .session(session);

      if (!user || !user.isActive) {
        throw new OrderError("User not found or inactive", 404);
      }

      const cart = await Cart.findOne({ userId }).session(session);
      if (!cart || cart.items.length === 0) {
        throw new OrderError("Cart is empty", 400);
      }

      let addressDoc = null;
      if (input.addressId) {
        addressDoc = await Address.findOne({
          _id: input.addressId,
          userId,
        })
          .session(session)
          .lean();

        if (!addressDoc) {
          throw new OrderError("Delivery address not found", 404);
        }
      } else {
        addressDoc = await Address.findOne({ userId, isDefault: true })
          .session(session)
          .lean();

        if (!addressDoc) {
          addressDoc = await Address.findOne({ userId })
            .sort({ createdAt: -1 })
            .session(session)
            .lean();
        }

        if (!addressDoc) {
          throw new OrderError(
            "No delivery address found. Please add a delivery address first.",
            400,
          );
        }
      }

      const dishIds = cart.items.map((item) => item.dishId);
      const dishes = await Dish.find({ id: { $in: dishIds } })
        .session(session)
        .lean();

      const dishMap = new Map(dishes.map((dish) => [dish.id, dish]));

      const restaurantIds = new Set<string>();
      const orderItems: IOrderItem[] = [];
      const dishPrepMinutes: number[] = [];
      let subtotal = 0;

      for (const cartItem of cart.items) {
        if (!Number.isInteger(cartItem.quantity) || cartItem.quantity < 1) {
          throw new OrderError(
            `Invalid quantity for dish "${cartItem.dishId}"`,
            400,
          );
        }

        const dish = dishMap.get(cartItem.dishId);
        if (!dish) {
          throw new OrderError(
            `Dish "${cartItem.dishId}" is no longer available`,
            404,
          );
        }

        validateDietaryAndAllergens(
          user.dietaryPreference,
          user.allergens,
          dish,
        );

        restaurantIds.add(dish.restaurant_id);
        dishPrepMinutes.push(dish.prep_minutes);

        const totalPrice = roundCurrency(dish.price * cartItem.quantity);
        subtotal += totalPrice;

        orderItems.push({
          dishId: dish.id,
          name: dish.name,
          quantity: cartItem.quantity,
          unitPrice: dish.price,
          totalPrice,
        });
      }

      if (restaurantIds.size !== 1) {
        throw new OrderError(
          "All items in an order must belong to the same restaurant",
          400,
        );
      }

      const [restaurantId] = Array.from(restaurantIds);
      const restaurant = await Restaurant.findOne({ id: restaurantId })
        .session(session)
        .lean();

      if (!restaurant) {
        throw new OrderError("Restaurant not found", 404);
      }

      if (!restaurant.is_open) {
        throw new OrderError(
          "Restaurant is currently closed and cannot accept orders",
          400,
        );
      }

      const estimate = calculateDeliveryEstimate({
        restaurantLat: restaurant.lat,
        restaurantLng: restaurant.lng,
        addressLat: addressDoc.lat,
        addressLng: addressDoc.lng,
        dishPrepMinutes,
      });

      subtotal = roundCurrency(subtotal);
      const deliveryFee = estimate.deliveryFee;
      const tax = roundCurrency(subtotal * TAX_RATE);
      const totalAmount = roundCurrency(subtotal + deliveryFee + tax);

      const orderPayload = {
        orderId: generateOrderId(),
        userId,
        restaurantId,
        items: orderItems,
        deliveryAddress: {
          street: addressDoc.street,
          area: addressDoc.area,
          city: addressDoc.city,
          state: addressDoc.state,
          pincode: addressDoc.pincode,
          ...(addressDoc.landmark !== undefined
            ? { landmark: addressDoc.landmark }
            : {}),
        },
        deliveryEstimate: {
          distanceKm: estimate.distanceKm,
          prepMinutes: estimate.prepMinutes,
          travelMinutes: estimate.travelMinutes,
          estimatedDeliveryMinutes: estimate.estimatedDeliveryMinutes,
          isEstimate: estimate.isEstimate,
          estimateBasis: estimate.estimateBasis,
        },
        subtotal,
        deliveryFee,
        tax,
        totalAmount,
        paymentStatus: "PENDING" as const,
        orderStatus: "PLACED" as const,
        ...(input.idempotencyKey
          ? { idempotencyKey: input.idempotencyKey }
          : {}),
      };

      const [savedOrder] = await Order.create([orderPayload], { session });

      cart.items = [];
      cart.restaurantId = null;
      cart.subtotal = 0;
      await cart.save({ session });

      createdOrder = formatOrder(savedOrder);
    });

    if (!createdOrder) {
      throw new OrderError("Failed to create order", 500);
    }

    const placedOrder: OrderResponse = createdOrder;

    await CreateNotification({
      userId,
      orderId: placedOrder.orderId,
      type: "ORDER_PLACED",
      title: "Order Placed",
      message: `Your order ${placedOrder.orderId} has been placed successfully.`,
    }).catch(() => {});

    return { order: placedOrder, isDuplicate: false };
  } catch (error: any) {
    if (error?.code === 11000 && input.idempotencyKey) {
      const existing = await Order.findOne({
        userId,
        idempotencyKey: input.idempotencyKey,
      }).lean();

      if (existing) {
        return { order: formatOrder(existing), isDuplicate: true };
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

export const GetUserOrders = async (
  userId: string,
  query: Partial<OrderHistoryQuery> = {},
): Promise<{
  orders: OrderResponse[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> => {
  const page = query.page ?? 1;
  const limit = query.limit ?? 10;
  const filter: Record<string, any> = { userId };

  if (query.status) {
    filter.orderStatus = query.status;
  }

  if (query.startDate || query.endDate) {
    filter.createdAt = {};
    if (query.startDate) {
      filter.createdAt.$gte = new Date(query.startDate);
    }
    if (query.endDate) {
      filter.createdAt.$lte = new Date(query.endDate);
    }
  }

  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  return {
    orders: orders.map(formatOrder),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const GetUserOrderStats = async (userId: string) => {
  const orders = await Order.find({ userId })
    .select("orderStatus paymentStatus totalAmount restaurantId items")
    .lean();

  let totalSpent = 0;
  let deliveredOrders = 0;
  let cancelledOrders = 0;
  const dishCounts = new Map<string, { dishId: string; name: string; count: number }>();

  for (const order of orders) {
    if (order.orderStatus === "DELIVERED") deliveredOrders += 1;
    if (order.orderStatus === "CANCELLED") cancelledOrders += 1;
    if (order.orderStatus !== "CANCELLED") {
      totalSpent += order.totalAmount;
    }

    for (const item of order.items) {
      const existing = dishCounts.get(item.dishId);
      if (existing) {
        existing.count += item.quantity;
      } else {
        dishCounts.set(item.dishId, {
          dishId: item.dishId,
          name: item.name,
          count: item.quantity,
        });
      }
    }
  }

  const frequentDishes = Array.from(dishCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalOrders: orders.length,
    deliveredOrders,
    cancelledOrders,
    totalSpent: roundCurrency(totalSpent),
    frequentDishes,
  };
};

export const ReorderToCart = async (userId: string, orderId: string) => {
  const user = await User.findById(userId).select(
    "dietaryPreference allergens isActive",
  );
  if (!user || !user.isActive) {
    throw new OrderError("User not found or inactive", 404);
  }

  const order = await Order.findOne({ orderId, userId }).lean();
  if (!order) {
    throw new OrderError("Order not found", 404);
  }

  const restaurant = await Restaurant.findOne({ id: order.restaurantId }).lean();
  if (!restaurant) {
    throw new OrderError("Restaurant not found", 404);
  }
  if (!restaurant.is_open) {
    throw new OrderError("Restaurant is currently closed", 400);
  }

  const dishIds = order.items.map((i) => i.dishId);
  const dishes = await Dish.find({ id: { $in: dishIds } }).lean();
  const dishMap = new Map(dishes.map((d) => [d.id, d]));

  const newItems = [];
  let subtotal = 0;

  for (const prevItem of order.items) {
    const dish = dishMap.get(prevItem.dishId);
    if (!dish) {
      throw new OrderError(
        `Dish "${prevItem.dishId}" is no longer available`,
        404,
      );
    }

    validateDietaryAndAllergens(user.dietaryPreference, user.allergens, dish);

    const totalPrice = roundCurrency(dish.price * prevItem.quantity);
    subtotal += totalPrice;

    newItems.push({
      dishId: dish.id,
      restaurantId: dish.restaurant_id,
      name: dish.name,
      quantity: prevItem.quantity,
      unitPrice: dish.price,
      totalPrice,
    });
  }

  subtotal = roundCurrency(subtotal);

  let cart = await Cart.findOne({ userId });
  if (!cart) {
    cart = new Cart({
      userId,
      restaurantId: order.restaurantId,
      items: newItems,
      subtotal,
    });
  } else {
    cart.restaurantId = order.restaurantId;
    cart.items = newItems;
    cart.subtotal = subtotal;
  }

  await cart.save();

  return {
    items: cart.items.map((item) => ({
      dishId: item.dishId,
      restaurantId: item.restaurantId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
    subtotal: cart.subtotal,
  };
};

export const GetOrderById = async (
  userId: string,
  orderId: string,
): Promise<OrderResponse> => {
  const order = await Order.findOne({ orderId, userId }).lean();

  if (!order) {
    throw new OrderError("Order not found", 404);
  }

  return formatOrder(order);
};

export const CancelOrder = async (
  userId: string,
  orderId: string,
): Promise<OrderResponse> => {
  // Atomic conditional state transition to prevent concurrent double-cancel races
  const updated = await Order.findOneAndUpdate(
    {
      orderId,
      userId,
      orderStatus: { $in: Array.from(CANCELLABLE_STATUSES) },
    },
    { $set: { orderStatus: "CANCELLED" } },
    { returnDocument: "after" },
  );

  if (!updated) {
    const existing = await Order.findOne({ orderId, userId }).lean();
    if (!existing) {
      throw new OrderError("Order not found", 404);
    }
    if (existing.orderStatus === "CANCELLED") {
      throw new OrderError("Order is already cancelled", 409);
    }
    throw new OrderError(
      `Order cannot be cancelled in "${existing.orderStatus}" status`,
      400,
    );
  }

  await CreateNotification({
    userId,
    orderId: updated.orderId,
    type: "ORDER_CANCELLED",
    title: "Order Cancelled",
    message: `Your order ${updated.orderId} has been cancelled.`,
  }).catch(() => {});

  return formatOrder(updated);
};

export const GetOrderStatus = async (
  userId: string,
  orderId: string,
): Promise<{
  orderId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  updatedAt: Date;
}> => {
  const order = await Order.findOne({ orderId, userId })
    .select("orderId orderStatus paymentStatus updatedAt")
    .lean();

  if (!order) {
    throw new OrderError("Order not found", 404);
  }

  return {
    orderId: order.orderId,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    updatedAt: order.updatedAt,
  };
};
