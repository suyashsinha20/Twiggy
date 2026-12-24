import Dish from "../models/dish.model.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import Review, { IReview } from "../models/review.model.js";
import type {
  CreateReviewInput,
  UpdateReviewInput,
} from "../validators/review.validator.js";

export class ReviewError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ReviewError";
    this.statusCode = statusCode;
  }
}

const formatReview = (review: IReview | any) => {
  return {
    id: review._id.toString(),
    userId: review.userId.toString(),
    orderId: review.orderId.toString(),
    restaurantId: review.restaurantId,
    ...(review.dishId !== undefined ? { dishId: review.dishId } : {}),
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
};

const recalculateAggregateRating = async (
  restaurantId: string,
  dishId?: string,
) => {
  if (dishId) {
    const agg = await Review.aggregate([
      { $match: { dishId } },
      { $group: { _id: "$dishId", avgRating: { $avg: "$rating" } } },
    ]);
    if (agg.length > 0) {
      await Dish.updateOne(
        { id: dishId },
        { $set: { rating: Math.round(agg[0].avgRating * 10) / 10 } },
      );
    }
    return;
  }

  const agg = await Review.aggregate([
    { $match: { restaurantId, dishId: { $exists: false } } },
    { $group: { _id: "$restaurantId", avgRating: { $avg: "$rating" } } },
  ]);
  if (agg.length > 0) {
    await Restaurant.updateOne(
      { id: restaurantId },
      { $set: { rating: Math.round(agg[0].avgRating * 10) / 10 } },
    );
  }
};

export const CreateReview = async (
  userId: string,
  input: CreateReviewInput,
) => {
  const order = await Order.findOne({
    orderId: input.orderId,
    userId,
  }).lean();

  if (!order) {
    throw new ReviewError("Order not found", 404);
  }

  if (order.orderStatus !== "DELIVERED") {
    throw new ReviewError("Only delivered orders can be reviewed", 400);
  }

  const restaurantId = input.restaurantId || order.restaurantId;
  if (restaurantId !== order.restaurantId) {
    throw new ReviewError("Restaurant does not match the order", 400);
  }

  if (input.dishId) {
    const orderedDish = order.items.some(
      (item) => item.dishId === input.dishId,
    );
    if (!orderedDish) {
      throw new ReviewError("Dish was not part of this order", 400);
    }
  }

  try {
    const review = await Review.create({
      userId,
      orderId: order._id,
      restaurantId,
      ...(input.dishId ? { dishId: input.dishId } : {}),
      rating: input.rating,
      comment: input.comment ?? "",
    });

    await recalculateAggregateRating(restaurantId, input.dishId);

    return formatReview(review);
  } catch (error: any) {
    if (error?.code === 11000) {
      throw new ReviewError(
        "You have already reviewed this item for this order",
        409,
      );
    }
    throw error;
  }
};

export const GetRestaurantReviews = async (restaurantId: string) => {
  const reviews = await Review.find({
    restaurantId,
    dishId: { $exists: false },
  })
    .sort({ createdAt: -1 })
    .lean();

  return reviews.map(formatReview);
};

export const GetDishReviews = async (dishId: string) => {
  const reviews = await Review.find({ dishId }).sort({ createdAt: -1 }).lean();

  return reviews.map(formatReview);
};

export const UpdateReview = async (
  userId: string,
  reviewId: string,
  input: UpdateReviewInput,
) => {
  const review = await Review.findOne({ _id: reviewId, userId });
  if (!review) {
    throw new ReviewError("Review not found", 404);
  }

  if (input.rating !== undefined) review.rating = input.rating;
  if (input.comment !== undefined) review.comment = input.comment;
  await review.save();

  await recalculateAggregateRating(review.restaurantId, review.dishId);

  return formatReview(review);
};

export const DeleteReview = async (userId: string, reviewId: string) => {
  const deleted = await Review.findOneAndDelete({ _id: reviewId, userId });
  if (!deleted) {
    throw new ReviewError("Review not found", 404);
  }

  await recalculateAggregateRating(deleted.restaurantId, deleted.dishId);

  return { deletedId: reviewId };
};
