import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { sensitiveRouteRateLimiter } from "../middleware/rateLimit.middleware.js";
import {
  cancelOrder,
  checkoutOrder,
  getOrderById,
  getOrderStatus,
  getOrderStats,
  getOrders,
  reorderOrder,
} from "../controllers/order.controller.js";

const router = Router();

router.use(authenticate);

router.post("/checkout", sensitiveRouteRateLimiter, checkoutOrder);
router.get("/stats", getOrderStats);
router.get("/", getOrders);
router.post("/:orderId/reorder", reorderOrder);
router.get("/:orderId", getOrderById);
router.patch("/:orderId/cancel", cancelOrder);
router.get("/:orderId/status", getOrderStatus);

export default router;
