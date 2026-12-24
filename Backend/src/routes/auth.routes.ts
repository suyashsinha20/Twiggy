import { Router } from "express";
import type { Request, Response } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import { authRateLimiter } from "../middleware/rateLimit.middleware.js";

import { register, login } from "../controllers/auth.controller.js";

import {
  getProfile,
  updateProfile,
} from "../controllers/profile.controller.js";

const router = Router();

router.post("/register", authRateLimiter, register);
router.post("/login", authRateLimiter, login);

router.get("/me", authenticate, (req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    message: "Authentication successful",
    userId: req.userId,
  });
});

router.get("/profile", authenticate, getProfile);
router.put("/profile", authenticate, updateProfile);

export default router;
