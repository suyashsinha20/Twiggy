import { Router } from "express";

import { getRestaurantReviews } from "../controllers/review.controller.js";

import {
  getAllRestaurants,
  getRestaurantById,
  getRestaurantMenu,
} from "../controllers/restaurant.controller.js";

const router = Router();

router.get("/", getAllRestaurants);
router.get("/:id/menu", getRestaurantMenu);
router.get("/:id/reviews", getRestaurantReviews);
router.get("/:id", getRestaurantById);

export default router;
