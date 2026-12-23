import type { Request, Response } from "express";

import {
  GetUserProfile,
  UpdateUserProfile,
} from "../services/profile.service.js";

import { updateProfileSchema } from "../validators/auth.validator.js";

// Format user data before sending it to the client
const formatUserProfile = (user: any) => {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    address: user.address,
    dietaryPreference: user.dietaryPreference,
    allergens: user.allergens,
    defaultBudget: user.defaultBudget,
  };
};

// GET USER PROFILE
export const getProfile = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const user = await GetUserProfile(req.userId);

    return res.status(200).json({
      success: true,
      message: "Profile fetched successfully",
      data: formatUserProfile(user),
    });
  } catch (err: any) {
    console.error("Get Profile Error:", err);

    return res.status(err.message === "User not found" ? 404 : 500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};

// UPDATE USER PROFILE
export const updateProfile = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues,
      });
    }

    const updatedUser = await UpdateUserProfile(req.userId, validation.data);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: formatUserProfile(updatedUser),
    });
  } catch (err: any) {
    console.error("Update Profile Error:", err);

    return res.status(err.message === "User not found" ? 404 : 500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};
