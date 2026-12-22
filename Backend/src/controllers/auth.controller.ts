
import { Request, Response } from "express";
import { registerSchema } from "../validators/auth.validator.js";
import { RegisterUser } from "../services/auth.service.js";

export const register = async (
    req: Request,
    res: Response
) => {
    try {
        // Validate request body
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
        }

        // Register user
        const result = await RegisterUser(validation.data);

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: result
        });

    } catch (error: any) {

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        console.error("Registration Error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Internal server error"
        });
    }
};
