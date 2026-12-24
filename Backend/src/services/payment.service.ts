import crypto from "node:crypto";
import { loadEnv } from "../config/env.js";
import Order from "../models/order.model.js";
import Payment, {
  IPayment,
  PaymentRecordStatus,
} from "../models/payment.model.js";
import { CreateNotification } from "./notification.service.js";
import type { VerifyPaymentInput } from "../validators/payment.validator.js";

export class PaymentError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "PaymentError";
    this.statusCode = statusCode;
  }
}

export interface PaymentResponse {
  paymentId: string;
  providerOrderId: string;
  providerPaymentId?: string;
  orderId: string;
  userId: string;
  provider: string;
  mode: "test" | "live";
  amount: number;
  currency: string;
  status: PaymentRecordStatus;
  failureReason?: string;
  refundId?: string;
  refundedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const getPaymentSecrets = () => {
  const env = loadEnv();
  return {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    mode: env.NODE_ENV === "production" ? ("live" as const) : ("test" as const),
  };
};

export const computeRazorpaySignature = (
  providerOrderId: string,
  providerPaymentId: string,
  secret: string,
): string => {
  return crypto
    .createHmac("sha256", secret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest("hex");
};

export const computeWebhookSignature = (
  rawPayload: string,
  secret: string,
): string => {
  return crypto
    .createHmac("sha256", secret)
    .update(rawPayload)
    .digest("hex");
};

const safeCompareHex = (expectedHex: string, receivedHex: string): boolean => {
  try {
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(receivedHex, "hex");
    if (a.length === 0 || a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};

const formatPayment = (payment: IPayment | any): PaymentResponse => {
  return {
    paymentId: payment.paymentId,
    providerOrderId: payment.providerOrderId,
    ...(payment.providerPaymentId !== undefined
      ? { providerPaymentId: payment.providerPaymentId }
      : {}),
    orderId: payment.orderId,
    userId: payment.userId.toString(),
    provider: payment.provider,
    mode: payment.mode,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    ...(payment.failureReason !== undefined
      ? { failureReason: payment.failureReason }
      : {}),
    ...(payment.refundId !== undefined ? { refundId: payment.refundId } : {}),
    ...(payment.refundedAt !== undefined
      ? { refundedAt: payment.refundedAt }
      : {}),
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
};

const generateId = (prefix: string): string => {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
};

export const CreatePayment = async (
  userId: string,
  orderId: string,
): Promise<{ payment: PaymentResponse; keyId: string; reused: boolean }> => {
  const { keyId, mode } = getPaymentSecrets();

  const order = await Order.findOne({ orderId, userId }).lean();
  if (!order) {
    throw new PaymentError("Order not found", 404);
  }

  if (order.orderStatus === "CANCELLED") {
    throw new PaymentError("Cannot initiate payment for a cancelled order", 400);
  }

  if (order.paymentStatus === "PAID") {
    throw new PaymentError("Order is already paid", 409);
  }

  const existing = await Payment.findOne({
    orderId,
    userId,
    status: "CREATED",
  }).sort({ createdAt: -1 });

  if (existing) {
    return { payment: formatPayment(existing), keyId, reused: true };
  }

  try {
    const payment = await Payment.create({
      paymentId: `PAY-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      providerOrderId: generateId("order"),
      orderId: order.orderId,
      userId,
      provider: "razorpay",
      mode,
      amount: order.totalAmount,
      currency: "INR",
      status: "CREATED",
    });

    return { payment: formatPayment(payment), keyId, reused: false };
  } catch (error: any) {
    if (error?.code === 11000) {
      const concurrent = await Payment.findOne({
        orderId,
        userId,
        status: "CREATED",
      }).sort({ createdAt: -1 });
      if (concurrent) {
        return { payment: formatPayment(concurrent), keyId, reused: true };
      }
    }
    throw error;
  }
};

export const VerifyPayment = async (
  userId: string,
  input: VerifyPaymentInput,
): Promise<{ payment: PaymentResponse; isDuplicate: boolean }> => {
  const { keySecret } = getPaymentSecrets();

  const payment = await Payment.findOne({
    orderId: input.orderId,
    providerOrderId: input.providerOrderId,
    userId,
  });

  if (!payment) {
    throw new PaymentError("Payment record not found", 404);
  }

  if (payment.status === "CAPTURED" || payment.status === "REFUNDED") {
    return { payment: formatPayment(payment), isDuplicate: true };
  }

  const order = await Order.findOne({ orderId: input.orderId, userId });
  if (!order) {
    throw new PaymentError("Order not found", 404);
  }

  const expectedSignature = computeRazorpaySignature(
    input.providerOrderId,
    input.providerPaymentId,
    keySecret,
  );

  if (!safeCompareHex(expectedSignature, input.signature)) {
    payment.status = "FAILED";
    payment.failureReason = "Invalid payment signature";
    await payment.save();

    order.paymentStatus = "FAILED";
    await order.save();

    await CreateNotification({
      userId,
      orderId: order.orderId,
      type: "PAYMENT_FAILED",
      title: "Payment Failed",
      message: `Payment verification failed for order ${order.orderId}.`,
    }).catch(() => {});

    throw new PaymentError("Invalid payment signature", 400);
  }

  payment.providerPaymentId = input.providerPaymentId;
  payment.status = "CAPTURED";
  payment.failureReason = undefined;
  await payment.save();

  order.paymentStatus = "PAID";
  if (order.orderStatus === "PLACED") {
    order.orderStatus = "CONFIRMED";
  }
  await order.save();

  await CreateNotification({
    userId,
    orderId: order.orderId,
    type: "ORDER_CONFIRMED",
    title: "Order Confirmed",
    message: `Payment received. Order ${order.orderId} is confirmed!`,
  }).catch(() => {});

  return { payment: formatPayment(payment), isDuplicate: false };
};

export const HandlePaymentWebhook = async (
  rawBody: string,
  signature: string | undefined,
  eventIdHeader: string | undefined,
  payload: any,
): Promise<{
  handled: boolean;
  isDuplicate: boolean;
  paymentId?: string;
  status?: PaymentRecordStatus;
}> => {
  if (!signature) {
    throw new PaymentError("Missing webhook signature", 401);
  }

  const { webhookSecret } = getPaymentSecrets();
  const expectedSignature = computeWebhookSignature(rawBody, webhookSecret);

  if (!safeCompareHex(expectedSignature, signature)) {
    throw new PaymentError("Invalid webhook signature", 401);
  }

  const event: string | undefined = payload?.event;
  const entity =
    payload?.payload?.payment?.entity || payload?.payload?.refund?.entity;
  const providerOrderId: string | undefined = entity?.order_id;
  const providerPaymentId: string | undefined =
    entity?.payment_id || entity?.id;

  if (!event || !providerOrderId) {
    throw new PaymentError("Invalid webhook payload", 400);
  }

  const existingPayment = await Payment.findOne({ providerOrderId }).lean();
  if (!existingPayment) {
    throw new PaymentError("Payment record not found", 404);
  }

  const eventId =
    eventIdHeader?.trim() || `${event}:${providerPaymentId || providerOrderId}`;

  // Atomic persistent deduplication: only one concurrent callback can add eventId
  const payment = await Payment.findOneAndUpdate(
    {
      providerOrderId,
      processedWebhookEvents: { $ne: eventId },
    },
    {
      $addToSet: { processedWebhookEvents: eventId },
    },
    { returnDocument: "after" },
  );

  if (!payment) {
    return {
      handled: false,
      isDuplicate: true,
      paymentId: existingPayment.paymentId,
      status: existingPayment.status,
    };
  }

  const order = await Order.findOne({ orderId: payment.orderId });

  if (event === "payment.captured") {
    if (payment.status !== "REFUNDED") {
      payment.status = "CAPTURED";
      if (providerPaymentId) {
        payment.providerPaymentId = providerPaymentId;
      }
      payment.failureReason = undefined;
      if (order && order.paymentStatus !== "REFUNDED") {
        order.paymentStatus = "PAID";
        if (order.orderStatus === "PLACED") {
          order.orderStatus = "CONFIRMED";
        }
        await order.save();
      }
      await payment.save();
    }
  } else if (event === "payment.failed") {
    if (payment.status !== "CAPTURED" && payment.status !== "REFUNDED") {
      payment.status = "FAILED";
      payment.failureReason =
        entity?.error_description || "Payment failed at provider";
      if (order && order.paymentStatus !== "PAID") {
        order.paymentStatus = "FAILED";
        await order.save();
      }
      await payment.save();
    }
  } else if (event === "refund.processed") {
    payment.status = "REFUNDED";
    payment.refundId = entity?.id || payment.refundId || generateId("rfnd");
    payment.refundedAt = new Date();
    if (order) {
      order.paymentStatus = "REFUNDED";
      await order.save();
    }
    await payment.save();
  }

  return {
    handled: true,
    isDuplicate: false,
    paymentId: payment.paymentId,
    status: payment.status,
  };
};

export const RefundPayment = async (
  userId: string,
  paymentId: string,
): Promise<{ payment: PaymentResponse; isDuplicate: boolean }> => {
  const existing = await Payment.findOne({ paymentId, userId }).lean();
  if (!existing) {
    throw new PaymentError("Payment record not found", 404);
  }

  if (existing.status === "REFUNDED") {
    return { payment: formatPayment(existing), isDuplicate: true };
  }

  if (existing.status !== "CAPTURED") {
    throw new PaymentError("Only captured payments can be refunded", 400);
  }

  const order = await Order.findOne({ orderId: existing.orderId, userId });
  if (!order) {
    throw new PaymentError("Order not found", 404);
  }

  if (order.orderStatus !== "CANCELLED") {
    throw new PaymentError(
      "Refund is only available for cancelled orders",
      400,
    );
  }

  // Atomic conditional state transition to prevent double refund races
  const updated = await Payment.findOneAndUpdate(
    { paymentId, userId, status: "CAPTURED" },
    {
      $set: {
        status: "REFUNDED",
        refundId: generateId("rfnd"),
        refundedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    const latest = await Payment.findOne({ paymentId, userId }).lean();
    if (latest?.status === "REFUNDED") {
      return { payment: formatPayment(latest), isDuplicate: true };
    }
    throw new PaymentError("Refund could not be processed", 409);
  }

  order.paymentStatus = "REFUNDED";
  await order.save();

  return { payment: formatPayment(updated), isDuplicate: false };
};

export const GetPaymentById = async (
  userId: string,
  paymentId: string,
): Promise<PaymentResponse> => {
  const payment = await Payment.findOne({ paymentId, userId }).lean();
  if (!payment) {
    throw new PaymentError("Payment record not found", 404);
  }

  return formatPayment(payment);
};
