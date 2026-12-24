import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "../models/user.model.js";
import { loadEnv } from "../config/env.js";
import { RegisterInput, LoginInput } from "../validators/auth.validator.js";
export const RegisterUser = async (data: RegisterInput) => {
  // 1. Check existing user
  const existingUser = await User.findOne({
    email: data.email,
  });

  if (existingUser) {
    throw new Error("Email already registered");
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    address: data.address,
    dietaryPreference: data.dietaryPreference,
    allergens: data.allergens,
    defaultBudget: data.defaultBudget,
  });

  const { JWT_SECRET: jwtSecret } = loadEnv();

  const token = jwt.sign(
    {
      sub: user._id.toString(),
    },
    jwtSecret,
    {
      expiresIn: "1d",
    },
  );

  // 5. Return safe user data
  return {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      address: user.address,
      dietaryPreference: user.dietaryPreference,
      allergens: user.allergens,
      defaultBudget: user.defaultBudget,
    },
  };
};

export const LoginUser = async (data: LoginInput) => {
  const user = await User.findOne({
    email: data.email,
  }).select("+passwordHash");

  if (!user) {
    throw new Error("Invalid email or password");
  }

  const isPasswordValid = await bcrypt.compare(
    data.password,
    user.passwordHash,
  );

  if (!isPasswordValid) {
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    throw new Error("Account is inactive");
  }

  const { JWT_SECRET: secret } = loadEnv();

  const token = jwt.sign({ sub: user._id.toString() }, secret, {
    expiresIn: "1d",
  });

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      dietaryPreference: user.dietaryPreference,
      defaultBudget: user.defaultBudget,
    },
  };
};
