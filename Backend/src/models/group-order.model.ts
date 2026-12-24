import mongoose, { Schema, Document } from "mongoose";

export const GROUP_ORDER_STATUSES = [
  "OPEN",
  "LOCKED",
  "CHECKED_OUT",
  "CANCELLED",
] as const;

export type GroupOrderStatus = (typeof GROUP_ORDER_STATUSES)[number];

export interface IGroupOrderItem {
  userId: mongoose.Types.ObjectId;
  dishId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface IGroupOrder extends Document {
  groupId: string;
  ownerId: mongoose.Types.ObjectId;
  inviteCode: string;
  restaurantId: string;
  members: mongoose.Types.ObjectId[];
  items: IGroupOrderItem[];
  subtotal: number;
  status: GroupOrderStatus;
  orderId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const groupOrderItemSchema = new Schema<IGroupOrderItem>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dishId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const groupOrderSchema = new Schema<IGroupOrder>(
  {
    groupId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    inviteCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    restaurantId: {
      type: String,
      required: true,
      trim: true,
    },
    members: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    items: {
      type: [groupOrderItemSchema],
      default: [],
    },
    subtotal: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: GROUP_ORDER_STATUSES,
      required: true,
      default: "OPEN",
    },
    orderId: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: "group_orders",
  },
);

const GroupOrder = mongoose.model<IGroupOrder>("GroupOrder", groupOrderSchema);

export default GroupOrder;
