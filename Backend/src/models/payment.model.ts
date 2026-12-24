import mongoose, { Schema, Document } from "mongoose";

export const PAYMENT_RECORD_STATUSES = [
  "CREATED",
  "AUTHORIZED",
  "CAPTURED",
  "FAILED",
  "REFUNDED",
] as const;

export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export interface IPayment extends Document {
  paymentId: string;
  providerOrderId: string;
  providerPaymentId?: string;
  orderId: string;
  userId: mongoose.Types.ObjectId;
  provider: string;
  mode: "test" | "live";
  amount: number;
  currency: string;
  status: PaymentRecordStatus;
  failureReason?: string;
  refundId?: string;
  refundedAt?: Date;
  processedWebhookEvents: string[];
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    paymentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    providerOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    providerPaymentId: {
      type: String,
      trim: true,
    },
    orderId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      required: true,
      default: "razorpay",
    },
    mode: {
      type: String,
      enum: ["test", "live"],
      required: true,
      default: "test",
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      default: "INR",
    },
    status: {
      type: String,
      enum: PAYMENT_RECORD_STATUSES,
      required: true,
      default: "CREATED",
      index: true,
    },
    failureReason: {
      type: String,
      trim: true,
    },
    refundId: {
      type: String,
      trim: true,
    },
    refundedAt: {
      type: Date,
    },
    processedWebhookEvents: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "payments",
  },
);

paymentSchema.index({ userId: 1, orderId: 1, createdAt: -1 });
paymentSchema.index(
  { orderId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "CREATED" },
  },
);

const Payment = mongoose.model<IPayment>("Payment", paymentSchema);

export default Payment;
