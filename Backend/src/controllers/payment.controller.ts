import type { Request, Response } from "express";
import {
  CreatePayment,
  GetPaymentById,
  HandlePaymentWebhook,
  PaymentError,
  RefundPayment,
  VerifyPayment,
} from "../services/payment.service.js";
import {
  createPaymentSchema,
  paymentIdParamSchema,
  verifyPaymentSchema,
} from "../validators/payment.validator.js";

const handlePaymentError = (
  res: Response,
  error: unknown,
  context: string,
) => {
  if (error instanceof PaymentError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  console.error(`${context}:`, error);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export const createPayment = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const validation = createPaymentSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { payment, keyId, reused } = await CreatePayment(
      req.userId,
      validation.data.orderId,
    );

    return res.status(reused ? 200 : 201).json({
      success: true,
      message: reused ? "Existing payment order returned" : "Payment order created",
      data: {
        ...payment,
        keyId,
      },
    });
  } catch (error) {
    return handlePaymentError(res, error, "Create Payment Error");
  }
};

export const verifyPayment = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const validation = verifyPaymentSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { payment, isDuplicate } = await VerifyPayment(
      req.userId,
      validation.data,
    );

    return res.status(200).json({
      success: true,
      message: isDuplicate
        ? "Payment already verified"
        : "Payment verified successfully",
      data: payment,
    });
  } catch (error) {
    return handlePaymentError(res, error, "Verify Payment Error");
  }
};

export const paymentWebhook = async (req: Request, res: Response) => {
  try {
    const signature = req.header("x-razorpay-signature");
    const eventId = req.header("x-razorpay-event-id");
    const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});

    const result = await HandlePaymentWebhook(
      rawBody,
      signature,
      eventId,
      req.body,
    );

    return res.status(200).json({
      success: true,
      message: result.isDuplicate
        ? "Duplicate webhook ignored"
        : "Webhook processed",
      data: result,
    });
  } catch (error) {
    return handlePaymentError(res, error, "Payment Webhook Error");
  }
};

export const refundPayment = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = paymentIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramValidation.error.issues,
      });
    }

    const { payment, isDuplicate } = await RefundPayment(
      req.userId,
      paramValidation.data.paymentId,
    );

    return res.status(200).json({
      success: true,
      message: isDuplicate
        ? "Payment already refunded"
        : "Refund processed successfully",
      data: payment,
    });
  } catch (error) {
    return handlePaymentError(res, error, "Refund Payment Error");
  }
};

export const getPaymentById = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = paymentIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment ID",
        errors: paramValidation.error.issues,
      });
    }

    const payment = await GetPaymentById(
      req.userId,
      paramValidation.data.paymentId,
    );

    return res.status(200).json({
      success: true,
      data: payment,
    });
  } catch (error) {
    return handlePaymentError(res, error, "Get Payment By ID Error");
  }
};
