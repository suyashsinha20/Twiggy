import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import {
  createReview,
  deleteReview,
  getDishReviews,
  getRestaurantReviews,
  updateReview,
} from "../controllers/review.controller.js";

const router = Router();

router.get("/restaurants/:id", getRestaurantReviews);
router.get("/dishes/:id", getDishReviews);

router.post("/", authenticate, createReview);
router.put("/:id", authenticate, updateReview);
router.delete("/:id", authenticate, deleteReview);

export default router;
