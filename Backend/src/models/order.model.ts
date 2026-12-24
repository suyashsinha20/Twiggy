import mongoose, { Schema, Document } from "mongoose";

export const ORDER_STATUSES = [
  "PLACED",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface IOrderItem {
  dishId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface IDeliveryAddress {
  street: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
}

export interface IDeliveryEstimateSnapshot {
  distanceKm: number | null;
  prepMinutes: number;
  travelMinutes: number;
  estimatedDeliveryMinutes: number;
  isEstimate: boolean;
  estimateBasis: "haversine_straight_line" | "fallback_default";
}

export interface IOrder extends Document {
  orderId: string;
  userId: mongoose.Types.ObjectId;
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
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    dishId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const deliveryAddressSchema = new Schema<IDeliveryAddress>(
  {
    street: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, match: /^[1-9][0-9]{5}$/ },
    landmark: { type: String, trim: true },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    restaurantId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: IOrderItem[]) => items.length > 0,
        message: "Order must contain at least one item",
      },
    },
    deliveryAddress: {
      type: deliveryAddressSchema,
      required: true,
    },
    deliveryEstimate: {
      type: new Schema<IDeliveryEstimateSnapshot>(
        {
          distanceKm: { type: Number, default: null },
          prepMinutes: { type: Number, required: true, min: 0 },
          travelMinutes: { type: Number, required: true, min: 0 },
          estimatedDeliveryMinutes: { type: Number, required: true, min: 0 },
          isEstimate: { type: Boolean, required: true, default: true },
          estimateBasis: {
            type: String,
            enum: ["haversine_straight_line", "fallback_default"],
            required: true,
          },
        },
        { _id: false },
      ),
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    deliveryFee: {
      type: Number,
      required: true,
      min: 0,
    },
    tax: {
      type: Number,
      required: true,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: "PENDING",
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: "PLACED",
      index: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: "orders",
  },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

const Order = mongoose.model<IOrder>("Order", orderSchema);

export default Order;
