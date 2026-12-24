import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { sensitiveRouteRateLimiter } from "../middleware/rateLimit.middleware.js";
import {
  createPayment,
  getPaymentById,
  paymentWebhook,
  refundPayment,
  verifyPayment,
} from "../controllers/payment.controller.js";

const router = Router();

// Webhook is authenticated via HMAC signature verification, not JWT
router.post("/webhook", paymentWebhook);

router.post("/create", authenticate, sensitiveRouteRateLimiter, createPayment);
router.post("/verify", authenticate, sensitiveRouteRateLimiter, verifyPayment);
router.post("/:paymentId/refund", authenticate, sensitiveRouteRateLimiter, refundPayment);
router.get("/:paymentId", authenticate, getPaymentById);

export default router;
