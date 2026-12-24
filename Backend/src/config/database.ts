
import mongoose from "mongoose";
import { loadEnv } from "./env.js";

export const connectDB = async (): Promise<void> => {
    const env = loadEnv();

    await mongoose.connect(env.MONGODB_URI);

    console.log("MongoDB connected successfully!");
};
