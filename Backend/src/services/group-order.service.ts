import crypto from "node:crypto";
import mongoose from "mongoose";
import Address from "../models/address.model.js";
import Dish from "../models/dish.model.js";
import GroupOrder, { IGroupOrder } from "../models/group-order.model.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";
import { calculateDeliveryEstimate } from "./delivery.service.js";

const TAX_RATE = 0.05;

export class GroupOrderError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "GroupOrderError";
    this.statusCode = statusCode;
  }
}

const roundCurrency = (value: number): number => Math.round(value * 100) / 100;

const generateInviteCode = (): string => {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
};

const formatGroupOrder = (group: IGroupOrder | any) => {
  return {
    groupId: group.groupId,
    ownerId: group.ownerId.toString(),
    inviteCode: group.inviteCode,
    restaurantId: group.restaurantId,
    members: group.members.map((m: any) => m.toString()),
    items: group.items.map((item: any) => ({
      userId: item.userId.toString(),
      dishId: item.dishId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
    subtotal: group.subtotal,
    status: group.status,
    ...(group.orderId ? { orderId: group.orderId } : {}),
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
};

const isMember = (group: IGroupOrder, userId: string): boolean => {
  return group.members.some((m) => m.toString() === userId);
};

const recalculateSubtotal = (group: IGroupOrder) => {
  let subtotal = 0;
  for (const item of group.items) {
    item.totalPrice = roundCurrency(item.unitPrice * item.quantity);
    subtotal += item.totalPrice;
  }
  group.subtotal = roundCurrency(subtotal);
};

export const CreateGroupOrder = async (
  ownerId: string,
  restaurantId: string,
) => {
  const restaurant = await Restaurant.findOne({ id: restaurantId }).lean();
  if (!restaurant) {
    throw new GroupOrderError("Restaurant not found", 404);
  }
  if (!restaurant.is_open) {
    throw new GroupOrderError("Restaurant is currently closed", 400);
  }

  const group = await GroupOrder.create({
    groupId: `GRP-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    ownerId,
    inviteCode: generateInviteCode(),
    restaurantId,
    members: [ownerId],
    items: [],
    subtotal: 0,
    status: "OPEN",
  });

  return formatGroupOrder(group);
};

export const JoinGroupOrder = async (userId: string, inviteCode: string) => {
  const group = await GroupOrder.findOne({
    inviteCode: inviteCode.trim().toUpperCase(),
  });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (group.status !== "OPEN") {
    throw new GroupOrderError("Group order is no longer open to join", 400);
  }

  if (!isMember(group, userId)) {
    group.members.push(new mongoose.Types.ObjectId(userId));
    await group.save();
  }

  return formatGroupOrder(group);
};

export const GetGroupOrder = async (userId: string, groupId: string) => {
  const group = await GroupOrder.findOne({ groupId });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (!isMember(group, userId)) {
    throw new GroupOrderError("Forbidden: not a member of this group order", 403);
  }

  return formatGroupOrder(group);
};

const validateMemberDietaryAndAllergens = (
  user: { dietaryPreference: "veg" | "nonveg" | "jain"; allergens: string[] },
  dish: {
    name: string;
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    allergens: string[];
  },
): void => {
  if (user.dietaryPreference === "veg" && dish.veg_type !== "veg") {
    throw new GroupOrderError(
      `Dish "${dish.name}" violates vegetarian dietary preference`,
      400,
    );
  }
  if (
    user.dietaryPreference === "jain" &&
    (!dish.jain_friendly || dish.veg_type !== "veg")
  ) {
    throw new GroupOrderError(`Dish "${dish.name}" is not Jain-friendly`, 400);
  }

  const normalizedUserAllergens = new Set(
    (user.allergens ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean),
  );
  const matchingAllergens = (dish.allergens ?? [])
    .map((a) => a.trim().toLowerCase())
    .filter((a) => normalizedUserAllergens.has(a));

  if (matchingAllergens.length > 0) {
    throw new GroupOrderError(
      `Dish "${dish.name}" contains restricted allergens: ${matchingAllergens.join(", ")}`,
      400,
    );
  }
};

export const AddGroupOrderItem = async (
  userId: string,
  groupId: string,
  dishId: string,
  quantity: number,
) => {
  const group = await GroupOrder.findOne({ groupId });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (!isMember(group, userId)) {
    throw new GroupOrderError("Forbidden: join the group order first", 403);
  }
  if (group.status !== "OPEN") {
    throw new GroupOrderError("Group order is not open for modifications", 400);
  }

  const [user, dish, restaurant] = await Promise.all([
    User.findById(userId).select("dietaryPreference allergens isActive"),
    Dish.findOne({ id: dishId }).lean(),
    Restaurant.findOne({ id: group.restaurantId }).lean(),
  ]);

  if (!user || !user.isActive) {
    throw new GroupOrderError("User not found or inactive", 404);
  }
  if (!dish) {
    throw new GroupOrderError("Dish not found", 404);
  }
  if (dish.restaurant_id !== group.restaurantId) {
    throw new GroupOrderError(
      "Dish must belong to the group order's restaurant",
      409,
    );
  }
  if (!restaurant || !restaurant.is_open) {
    throw new GroupOrderError("Restaurant is currently closed", 400);
  }

  validateMemberDietaryAndAllergens(user, dish);

  const existing = group.items.find(
    (item) => item.userId.toString() === userId && item.dishId === dish.id,
  );
  if (existing) {
    existing.quantity += quantity;
    existing.unitPrice = dish.price;
    existing.name = dish.name;
    existing.totalPrice = roundCurrency(existing.unitPrice * existing.quantity);
  } else {
    group.items.push({
      userId: new mongoose.Types.ObjectId(userId),
      dishId: dish.id,
      name: dish.name,
      quantity,
      unitPrice: dish.price,
      totalPrice: roundCurrency(dish.price * quantity),
    });
  }

  recalculateSubtotal(group);
  await group.save();

  return formatGroupOrder(group);
};

export const RemoveGroupOrderItem = async (
  userId: string,
  groupId: string,
  dishId: string,
) => {
  const group = await GroupOrder.findOne({ groupId });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (!isMember(group, userId)) {
    throw new GroupOrderError("Forbidden: not a member of this group order", 403);
  }
  if (group.status !== "OPEN") {
    throw new GroupOrderError("Group order is not open for modifications", 400);
  }

  const index = group.items.findIndex(
    (item) => item.userId.toString() === userId && item.dishId === dishId,
  );
  if (index === -1) {
    throw new GroupOrderError("Item not found in your group cart items", 404);
  }

  group.items.splice(index, 1);
  recalculateSubtotal(group);
  await group.save();

  return formatGroupOrder(group);
};

export const LockGroupOrder = async (userId: string, groupId: string) => {
  const group = await GroupOrder.findOne({ groupId });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (group.ownerId.toString() !== userId) {
    throw new GroupOrderError("Only the group owner can lock the cart", 403);
  }
  if (group.status !== "OPEN") {
    throw new GroupOrderError("Only open group orders can be locked", 400);
  }

  group.status = "LOCKED";
  await group.save();

  return formatGroupOrder(group);
};

export const CancelGroupOrder = async (userId: string, groupId: string) => {
  const group = await GroupOrder.findOne({ groupId });
  if (!group) {
    throw new GroupOrderError("Group order not found", 404);
  }
  if (group.ownerId.toString() !== userId) {
    throw new GroupOrderError("Only the group owner can cancel the group order", 403);
  }
  if (group.status === "CHECKED_OUT") {
    throw new GroupOrderError("Cannot cancel a checked-out group order", 400);
  }

  group.status = "CANCELLED";
  await group.save();

  return formatGroupOrder(group);
};

export const CheckoutGroupOrder = async (
  userId: string,
  groupId: string,
  addressId?: string,
) => {
  const session = await mongoose.startSession();

  try {
    let checkoutResult: {
      group: ReturnType<typeof formatGroupOrder>;
      order: {
        orderId: string;
        subtotal: number;
        deliveryFee: number;
        tax: number;
        totalAmount: number;
        orderStatus: string;
        paymentStatus: string;
      };
    } | null = null;

    await session.withTransaction(async () => {
      const existingGroup = await GroupOrder.findOne({ groupId }).session(
        session,
      );
      if (!existingGroup) {
        throw new GroupOrderError("Group order not found", 404);
      }
      if (existingGroup.ownerId.toString() !== userId) {
        throw new GroupOrderError("Only the group owner can checkout", 403);
      }
      if (
        existingGroup.status === "CHECKED_OUT" ||
        existingGroup.status === "CANCELLED"
      ) {
        throw new GroupOrderError(
          `Cannot checkout group order in "${existingGroup.status}" status`,
          409,
        );
      }
      if (existingGroup.items.length === 0) {
        throw new GroupOrderError("Group cart is empty", 400);
      }

      // Atomic conditional state transition to prevent concurrent duplicate checkout
      const lockedGroup = await GroupOrder.findOneAndUpdate(
        {
          _id: existingGroup._id,
          ownerId: userId,
          status: { $in: ["OPEN", "LOCKED"] },
        },
        { $set: { status: "CHECKED_OUT" } },
        { session, returnDocument: "after" },
      );

      if (!lockedGroup) {
        throw new GroupOrderError(
          "Group order has already been checked out or modified",
          409,
        );
      }

      const restaurant = await Restaurant.findOne({
        id: lockedGroup.restaurantId,
      })
        .session(session)
        .lean();
      if (!restaurant || !restaurant.is_open) {
        throw new GroupOrderError("Restaurant is currently closed", 400);
      }

      const addressDoc = addressId
        ? await Address.findOne({ _id: addressId, userId })
            .session(session)
            .lean()
        : await Address.findOne({ userId, isDefault: true })
            .session(session)
            .lean();

      if (!addressDoc) {
        throw new GroupOrderError("Delivery address not found", 404);
      }

      const memberUserIds = Array.from(
        new Set(lockedGroup.items.map((i) => i.userId.toString())),
      );
      const dishIds = lockedGroup.items.map((i) => i.dishId);

      const [members, dishes] = await Promise.all([
        User.find({ _id: { $in: memberUserIds } })
          .select("dietaryPreference allergens isActive")
          .session(session)
          .lean(),
        Dish.find({ id: { $in: dishIds } })
          .session(session)
          .lean(),
      ]);

      const memberMap = new Map(members.map((m) => [m._id.toString(), m]));
      const dishMap = new Map(dishes.map((d) => [d.id, d]));

      const aggregated = new Map<
        string,
        {
          dishId: string;
          name: string;
          quantity: number;
          unitPrice: number;
          totalPrice: number;
        }
      >();
      const prepTimes: number[] = [];
      let subtotal = 0;

      for (const item of lockedGroup.items) {
        const dish = dishMap.get(item.dishId);
        if (!dish) {
          throw new GroupOrderError(`Dish "${item.dishId}" not found`, 404);
        }
        if (dish.restaurant_id !== lockedGroup.restaurantId) {
          throw new GroupOrderError(
            `Dish "${item.dishId}" does not belong to the group restaurant`,
            400,
          );
        }

        const member = memberMap.get(item.userId.toString());
        if (!member || !member.isActive) {
          throw new GroupOrderError(
            "One or more group members are inactive or missing",
            400,
          );
        }

        validateMemberDietaryAndAllergens(member, dish);

        prepTimes.push(dish.prep_minutes);

        const lineTotal = roundCurrency(dish.price * item.quantity);
        subtotal += lineTotal;

        const prev = aggregated.get(dish.id);
        if (prev) {
          prev.quantity += item.quantity;
          prev.totalPrice = roundCurrency(prev.unitPrice * prev.quantity);
        } else {
          aggregated.set(dish.id, {
            dishId: dish.id,
            name: dish.name,
            quantity: item.quantity,
            unitPrice: dish.price,
            totalPrice: lineTotal,
          });
        }
      }

      subtotal = roundCurrency(subtotal);
      const estimate = calculateDeliveryEstimate({
        restaurantLat: restaurant.lat,
        restaurantLng: restaurant.lng,
        addressLat: addressDoc.lat,
        addressLng: addressDoc.lng,
        dishPrepMinutes: prepTimes,
      });
      const deliveryFee = estimate.deliveryFee;
      const tax = roundCurrency(subtotal * TAX_RATE);
      const totalAmount = roundCurrency(subtotal + deliveryFee + tax);

      const [order] = await Order.create(
        [
          {
            orderId: `ORD-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
            userId,
            restaurantId: lockedGroup.restaurantId,
            items: Array.from(aggregated.values()),
            deliveryAddress: {
              street: addressDoc.street,
              area: addressDoc.area,
              city: addressDoc.city,
              state: addressDoc.state,
              pincode: addressDoc.pincode,
              ...(addressDoc.landmark ? { landmark: addressDoc.landmark } : {}),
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
            paymentStatus: "PENDING",
            orderStatus: "PLACED",
          },
        ],
        { session },
      );

      lockedGroup.orderId = order.orderId;
      await lockedGroup.save({ session });

      checkoutResult = {
        group: formatGroupOrder(lockedGroup),
        order: {
          orderId: order.orderId,
          subtotal: order.subtotal,
          deliveryFee: order.deliveryFee,
          tax: order.tax,
          totalAmount: order.totalAmount,
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus,
        },
      };
    });

    if (!checkoutResult) {
      throw new GroupOrderError("Failed to checkout group order", 500);
    }

    return checkoutResult;
  } finally {
    await session.endSession();
  }
};
