import Cart, { ICart, ICartItem } from "../models/cart.model.js";
import Dish from "../models/dish.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

export class CartError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "CartError";
    this.statusCode = statusCode;
  }
}

export interface CartResponseData {
  items: ICartItem[];
  subtotal: number;
}

const formatCart = (cart: Pick<ICart, "items" | "subtotal">): CartResponseData => {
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

const recalculateCart = (cart: ICart): void => {
  let subtotal = 0;

  for (const item of cart.items) {
    item.totalPrice = item.unitPrice * item.quantity;
    subtotal += item.totalPrice;
  }

  cart.subtotal = subtotal;

  if (cart.items.length === 0) {
    cart.restaurantId = null;
  }
};

const validateDietaryAndAllergens = (
  dietaryPreference: "veg" | "nonveg" | "jain",
  userAllergens: string[],
  dish: {
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    allergens: string[];
  },
): void => {
  if (dietaryPreference === "veg" && dish.veg_type !== "veg") {
    throw new CartError(
      "Dish violates your vegetarian dietary preference",
      400,
    );
  }

  if (
    dietaryPreference === "jain" &&
    (!dish.jain_friendly || dish.veg_type !== "veg")
  ) {
    throw new CartError("Dish is not Jain-friendly", 400);
  }

  const normalizedUserAllergens = new Set(
    userAllergens.map((a) => a.trim().toLowerCase()).filter(Boolean),
  );

  const matchingAllergens = dish.allergens
    .map((a) => a.trim().toLowerCase())
    .filter((a) => normalizedUserAllergens.has(a));

  if (matchingAllergens.length > 0) {
    throw new CartError(
      `Dish contains restricted allergens: ${matchingAllergens.join(", ")}`,
      400,
    );
  }
};

export const AddToCart = async (
  userId: string,
  dishId: string,
  quantity: number,
): Promise<CartResponseData> => {
  const user = await User.findById(userId).select(
    "dietaryPreference allergens isActive",
  );

  if (!user || !user.isActive) {
    throw new CartError("User not found or inactive", 404);
  }

  const dish = await Dish.findOne({ id: dishId }).lean();
  if (!dish) {
    throw new CartError("Dish not found", 404);
  }

  const restaurant = await Restaurant.findOne({
    id: dish.restaurant_id,
  }).lean();
  if (!restaurant) {
    throw new CartError("Restaurant not found", 404);
  }

  if (!restaurant.is_open) {
    throw new CartError("Restaurant is currently closed", 400);
  }

  validateDietaryAndAllergens(user.dietaryPreference, user.allergens, dish);

  let cart = await Cart.findOne({ userId });

  if (!cart) {
    cart = new Cart({
      userId,
      restaurantId: dish.restaurant_id,
      items: [],
      subtotal: 0,
    });
  }

  if (
    cart.items.length > 0 &&
    cart.restaurantId &&
    cart.restaurantId !== dish.restaurant_id
  ) {
    throw new CartError(
      "Cart contains items from another restaurant. Please clear your cart first.",
      409,
    );
  }

  const existingItem = cart.items.find((item) => item.dishId === dish.id);

  if (existingItem) {
    existingItem.quantity += quantity;
    existingItem.unitPrice = dish.price;
    existingItem.name = dish.name;
    existingItem.totalPrice = existingItem.unitPrice * existingItem.quantity;
  } else {
    cart.items.push({
      dishId: dish.id,
      restaurantId: dish.restaurant_id,
      name: dish.name,
      quantity,
      unitPrice: dish.price,
      totalPrice: dish.price * quantity,
    });
  }

  cart.restaurantId = dish.restaurant_id;
  recalculateCart(cart);
  await cart.save();

  return formatCart(cart);
};

export const GetCart = async (userId: string): Promise<CartResponseData> => {
  const cart = await Cart.findOne({ userId }).lean();

  if (!cart) {
    return { items: [], subtotal: 0 };
  }

  return formatCart(cart);
};

export const UpdateCartItem = async (
  userId: string,
  dishId: string,
  quantity: number,
): Promise<CartResponseData> => {
  const cart = await Cart.findOne({ userId });

  if (!cart) {
    throw new CartError("Cart not found", 404);
  }

  const existingItem = cart.items.find((item) => item.dishId === dishId);
  if (!existingItem) {
    throw new CartError("Item not found in cart", 404);
  }

  const user = await User.findById(userId).select(
    "dietaryPreference allergens isActive",
  );
  if (!user || !user.isActive) {
    throw new CartError("User not found or inactive", 404);
  }

  const dish = await Dish.findOne({ id: dishId }).lean();
  if (!dish) {
    throw new CartError("Dish not found", 404);
  }

  const restaurant = await Restaurant.findOne({
    id: dish.restaurant_id,
  }).lean();
  if (!restaurant) {
    throw new CartError("Restaurant not found", 404);
  }

  if (!restaurant.is_open) {
    throw new CartError("Restaurant is currently closed", 400);
  }

  validateDietaryAndAllergens(user.dietaryPreference, user.allergens, dish);

  existingItem.quantity = quantity;
  existingItem.unitPrice = dish.price;
  existingItem.name = dish.name;
  existingItem.totalPrice = dish.price * quantity;

  recalculateCart(cart);
  await cart.save();

  return formatCart(cart);
};

export const RemoveCartItem = async (
  userId: string,
  dishId: string,
): Promise<CartResponseData> => {
  const cart = await Cart.findOne({ userId });

  if (!cart) {
    throw new CartError("Cart not found", 404);
  }

  const itemIndex = cart.items.findIndex((item) => item.dishId === dishId);
  if (itemIndex === -1) {
    throw new CartError("Item not found in cart", 404);
  }

  cart.items.splice(itemIndex, 1);
  recalculateCart(cart);
  await cart.save();

  return formatCart(cart);
};

export const ClearCart = async (userId: string): Promise<CartResponseData> => {
  const cart = await Cart.findOne({ userId });

  if (!cart) {
    return { items: [], subtotal: 0 };
  }

  cart.items = [];
  cart.restaurantId = null;
  cart.subtotal = 0;
  await cart.save();

  return formatCart(cart);
};
