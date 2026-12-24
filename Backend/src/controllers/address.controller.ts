import type { Request, Response } from "express";
import {
  AddAddress,
  AddressError,
  DeleteAddress,
  GetAddresses,
  SetDefaultAddress,
  UpdateAddress,
} from "../services/address.service.js";
import {
  addressIdParamSchema,
  createAddressSchema,
  updateAddressSchema,
} from "../validators/address.validator.js";

const handleAddressError = (res: Response, error: unknown, context: string) => {
  if (error instanceof AddressError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  console.error(`${context}:`, error);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export const addAddress = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const validation = createAddressSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const address = await AddAddress(req.userId, validation.data);

    return res.status(201).json({
      success: true,
      message: "Address added successfully",
      data: address,
    });
  } catch (error) {
    return handleAddressError(res, error, "Add Address Error");
  }
};

export const getAddresses = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const addresses = await GetAddresses(req.userId);

    return res.status(200).json({
      success: true,
      count: addresses.length,
      data: addresses,
    });
  } catch (error) {
    return handleAddressError(res, error, "Get Addresses Error");
  }
};

export const updateAddress = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = addressIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID",
        errors: paramValidation.error.issues,
      });
    }

    const bodyValidation = updateAddressSchema.safeParse(req.body);
    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: bodyValidation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const address = await UpdateAddress(
      req.userId,
      paramValidation.data.id,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      message: "Address updated successfully",
      data: address,
    });
  } catch (error) {
    return handleAddressError(res, error, "Update Address Error");
  }
};

export const deleteAddress = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = addressIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID",
        errors: paramValidation.error.issues,
      });
    }

    const result = await DeleteAddress(req.userId, paramValidation.data.id);

    return res.status(200).json({
      success: true,
      message: "Address deleted successfully",
      data: result,
    });
  } catch (error) {
    return handleAddressError(res, error, "Delete Address Error");
  }
};

export const setDefaultAddress = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const paramValidation = addressIdParamSchema.safeParse(req.params);
    if (!paramValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID",
        errors: paramValidation.error.issues,
      });
    }

    const address = await SetDefaultAddress(
      req.userId,
      paramValidation.data.id,
    );

    return res.status(200).json({
      success: true,
      message: "Default address updated",
      data: address,
    });
  } catch (error) {
    return handleAddressError(res, error, "Set Default Address Error");
  }
};
