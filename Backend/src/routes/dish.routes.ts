import { Router } from "express";

import { searchDishes } from "../controllers/dish.controller.js";
import { getDishReviews } from "../controllers/review.controller.js";

const router = Router();

router.get("/", searchDishes);
router.get("/:id/reviews", getDishReviews);

export default router;
