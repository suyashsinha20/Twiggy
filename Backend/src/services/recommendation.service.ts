import Dish from "../models/dish.model.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

const getOpenRestaurantIds = async (cuisine?: string): Promise<string[]> => {
  const filter: Record<string, any> = { is_open: true };
  if (cuisine) {
    filter.cuisine = new RegExp(`^${cuisine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  }
  const restaurants = await Restaurant.find(filter).select("id").lean();
  return restaurants.map((r) => r.id);
};

export const GetPopularDishes = async (options: {
  cuisine?: string;
  maxPrice?: number;
  limit?: number;
} = {}) => {
  const limit = Math.min(50, Math.max(1, options.limit ?? 10));
  const openIds = await getOpenRestaurantIds(options.cuisine);
  if (openIds.length === 0) return [];

  const filter: Record<string, any> = { restaurant_id: { $in: openIds } };
  if (options.maxPrice !== undefined && Number.isFinite(options.maxPrice)) {
    filter.price = { $lte: options.maxPrice };
  }

  return Dish.find(filter).sort({ rating: -1, price: 1 }).limit(limit).lean();
};

export const GetTrendingDishes = async (options: {
  limit?: number;
} = {}) => {
  const limit = Math.min(50, Math.max(1, options.limit ?? 10));
  const openIds = await getOpenRestaurantIds();
  if (openIds.length === 0) return [];

  const agg = await Order.aggregate([
    { $match: { orderStatus: { $ne: "CANCELLED" } } },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.dishId",
        orderCount: { $sum: "$items.quantity" },
      },
    },
    { $sort: { orderCount: -1 } },
    { $limit: limit * 2 },
  ]);

  const orderedIds = agg.map((a) => a._id as string);
  const countMap = new Map(agg.map((a) => [a._id as string, a.orderCount as number]));

  let dishes = orderedIds.length
    ? await Dish.find({
        id: { $in: orderedIds },
        restaurant_id: { $in: openIds },
      }).lean()
    : [];

  dishes.sort(
    (a, b) =>
      (countMap.get(b.id) ?? 0) - (countMap.get(a.id) ?? 0) ||
      b.rating - a.rating,
  );

  if (dishes.length < limit) {
    const existingIds = dishes.map((d) => d.id);
    const fill = await Dish.find({
      restaurant_id: { $in: openIds },
      id: { $nin: existingIds },
    })
      .sort({ rating: -1 })
      .limit(limit - dishes.length)
      .lean();
    dishes = [...dishes, ...fill];
  }

  return dishes.slice(0, limit).map((dish) => ({
    ...dish,
    orderCount: countMap.get(dish.id) ?? 0,
  }));
};

export const GetPersonalizedDishes = async (
  userId: string,
  options: { cuisine?: string; maxPrice?: number; limit?: number } = {},
) => {
  const user = await User.findById(userId)
    .select("dietaryPreference allergens defaultBudget")
    .lean();

  if (!user) {
    return [];
  }

  const limit = Math.min(50, Math.max(1, options.limit ?? 10));
  const openIds = await getOpenRestaurantIds(options.cuisine);
  if (openIds.length === 0) return [];

  const maxPrice =
    options.maxPrice !== undefined && Number.isFinite(options.maxPrice)
      ? options.maxPrice
      : user.defaultBudget;

  const filter: Record<string, any> = {
    restaurant_id: { $in: openIds },
    price: { $lte: maxPrice },
  };

  if (user.dietaryPreference === "veg") {
    filter.veg_type = "veg";
  } else if (user.dietaryPreference === "jain") {
    filter.veg_type = "veg";
    filter.jain_friendly = true;
  }

  const normalizedAllergens = user.allergens
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  if (normalizedAllergens.length > 0) {
    filter.allergens = { $nin: normalizedAllergens };
  }

  const pastOrders = await Order.find({
    userId,
    orderStatus: { $ne: "CANCELLED" },
  })
    .select("items")
    .lean();

  const userDishCounts = new Map<string, number>();
  for (const order of pastOrders) {
    for (const item of order.items) {
      userDishCounts.set(
        item.dishId,
        (userDishCounts.get(item.dishId) ?? 0) + item.quantity,
      );
    }
  }

  const candidates = await Dish.find(filter)
    .sort({ rating: -1, price: 1 })
    .limit(limit * 3)
    .lean();

  candidates.sort((a, b) => {
    const scoreA = a.rating + Math.min(1, (userDishCounts.get(a.id) ?? 0) * 0.25);
    const scoreB = b.rating + Math.min(1, (userDishCounts.get(b.id) ?? 0) * 0.25);
    return scoreB - scoreA || a.price - b.price;
  });

  return candidates.slice(0, limit).map((dish) => ({
    ...dish,
    previouslyOrderedCount: userDishCounts.get(dish.id) ?? 0,
  }));
};
