import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import {
  addGroupOrderItem,
  cancelGroupOrder,
  checkoutGroupOrder,
  createGroupOrder,
  getGroupOrder,
  joinGroupOrder,
  lockGroupOrder,
  removeGroupOrderItem,
} from "../controllers/group-order.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", createGroupOrder);
router.post("/join", joinGroupOrder);
router.get("/:groupId", getGroupOrder);
router.post("/:groupId/items", addGroupOrderItem);
router.delete("/:groupId/items/:dishId", removeGroupOrderItem);
router.patch("/:groupId/lock", lockGroupOrder);
router.patch("/:groupId/cancel", cancelGroupOrder);
router.post("/:groupId/checkout", checkoutGroupOrder);

export default router;
