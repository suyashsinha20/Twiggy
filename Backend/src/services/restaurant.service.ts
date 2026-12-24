import Dish from "../models/dish.model.js";
import Restaurant from "../models/restaurant.model.js";
interface RestaurantFilters {
  city?: string;
  cuisine?: string;
  is_open?: boolean;
  minRating?: number;
  price_band?: number;
}
export const GetAllRestaurants = async (filters: RestaurantFilters = {}) => {
  let query = Restaurant.find();

  if (filters.city) {
    query = query.where("city").equals(filters.city);
  }

  if (filters.cuisine) {
    query = query.where("cuisine").equals(filters.cuisine);
  }

  if (filters.is_open !== undefined) {
    query = query.where("is_open").equals(filters.is_open);
  }

  if (filters.minRating !== undefined) {
    query = query.where("rating").gte(filters.minRating);
  }

  if (filters.price_band !== undefined) {
    query = query.where("price_band").equals(filters.price_band);
  }

  return await query.sort({ rating: -1 }).lean();
};

// 2. Get restaurant by custom ID
export const GetRestaurantById = async (restaurantId: string) => {
  return await Restaurant.findOne({ id: restaurantId }).lean();
};

// 3. Get restaurant menu
export const GetRestaurantMenu = async (restaurantId: string) => {
  const restaurant = await Restaurant.findOne({
    id: restaurantId,
  }).lean();

  if (!restaurant) {
    return null;
  }

  const dishes = await Dish.find({
    restaurant_id: restaurantId,
  })
    .sort({ rating: -1 })
    .lean();

  return {
    restaurant,
    dishes,
  };
};
