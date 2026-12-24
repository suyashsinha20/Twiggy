import Dish from "../models/dish.model.js";

interface DishFilters {
  restaurant_id?: string;
  veg_type?: "veg" | "egg" | "nonveg";
  jain_friendly?: boolean;
  maxPrice?: number;
  minRating?: number;
  spice_level?: number;
  excludeAllergens?: string[];
}

export const SearchDishes = async (filters: DishFilters = {}) => {
  const query: Record<string, any> = {};

  if (filters.restaurant_id) {
    query.restaurant_id = filters.restaurant_id;
  }

  if (filters.veg_type) {
    query.veg_type = filters.veg_type;
  }

  if (filters.jain_friendly !== undefined) {
    query.jain_friendly = filters.jain_friendly;
  }

  if (filters.maxPrice !== undefined) {
    query.price = { $lte: filters.maxPrice };
  }

  if (filters.minRating !== undefined) {
    query.rating = { $gte: filters.minRating };
  }

  if (filters.spice_level !== undefined) {
    query.spice_level = filters.spice_level;
  }

  if (filters.excludeAllergens?.length) {
    query.allergens = {
      $nin: filters.excludeAllergens,
    };
  }

  return await Dish.find(query).sort({ rating: -1 }).lean();
};
