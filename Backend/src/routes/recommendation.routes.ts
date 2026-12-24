import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import {
  getPersonalizedDishes,
  getPopularDishes,
  getTrendingDishes,
} from "../controllers/recommendation.controller.js";

const router = Router();

router.get("/popular", getPopularDishes);
router.get("/trending", getTrendingDishes);
router.get("/personalized", authenticate, getPersonalizedDishes);

export default router;
