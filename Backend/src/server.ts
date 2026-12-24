import "dotenv/config";
import mongoose from "mongoose";

import app from "./app.js";
import { connectDB } from "./config/database.js";
import { loadEnv } from "./config/env.js";

const startServer = async () => {
  try {
    const env = loadEnv();
    await connectDB();

    const server = app.listen(env.PORT, () => {
      console.log(`Twiggy server running on port ${env.PORT} (${env.NODE_ENV})`);
    });

    const shutdown = (signal: string) => {
      console.log(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        try {
          await mongoose.disconnect();
          console.log("MongoDB disconnected cleanly.");
          process.exit(0);
        } catch (err) {
          console.error("Error during MongoDB disconnect:", err);
          process.exit(1);
        }
      });

      // Force exit if connections hang too long
      setTimeout(() => {
        console.error("Forced shutdown after timeout.");
        process.exit(1);
      }, 10_000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
};

startServer();
