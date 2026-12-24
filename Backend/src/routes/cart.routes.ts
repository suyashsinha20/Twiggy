import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import {
  addToCart,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../controllers/cart.controller.js";

const router = Router();

router.use(authenticate);

router.post("/add", addToCart);
router.get("/", getCart);
router.put("/update/:dishId", updateCartItem);
router.delete("/remove/:dishId", removeCartItem);
router.delete("/clear", clearCart);

export default router;
