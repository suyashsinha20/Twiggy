import mongoose, { Schema, Document } from "mongoose";

export interface IReview extends Document {
  userId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  restaurantId: string;
  dishId?: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    restaurantId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    dishId: {
      type: String,
      trim: true,
      index: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  {
    timestamps: true,
    collection: "reviews",
  },
);

// One restaurant review (dishId absent) or one dish review per order per user
reviewSchema.index(
  { userId: 1, orderId: 1, restaurantId: 1, dishId: 1 },
  { unique: true },
);

const Review = mongoose.model<IReview>("Review", reviewSchema);

export default Review;
