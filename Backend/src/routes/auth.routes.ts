import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import type { Request, Response } from "express";

import { register, login } from "../controllers/auth.controller.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);

router.get("/me", authenticate, (req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    message: "Authentication successful",
    userId: req.userId,
  });
});
export default router;
