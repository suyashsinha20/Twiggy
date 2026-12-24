import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { loadEnv } from "./config/env.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { notFoundMiddleware } from "./middleware/notFound.middleware.js";
import restaurantRoutes from "./routes/restaurant.routes.js";
import authRoutes from "./routes/auth.routes.js";
import dishRoutes from "./routes/dish.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import addressRoutes from "./routes/address.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import groupOrderRoutes from "./routes/group-order.routes.js";
import recommendationRoutes from "./routes/recommendation.routes.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, server-to-server, tests)
      if (!origin) {
        return callback(null, true);
      }

      const { CORS_ORIGINS, NODE_ENV } = loadEnv();
      if (CORS_ORIGINS.length === 0 && NODE_ENV !== "production") {
        return callback(null, true);
      }

      if (CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  }),
);
app.use(
  express.json({
    limit: process.env.JSON_BODY_LIMIT || "1mb",
    verify: (req: express.Request, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  }),
);
app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.JSON_BODY_LIMIT || "1mb",
  }),
);

app.use("/api/auth", authRoutes);
app.use("/api/commerce/restaurants", restaurantRoutes);
app.use("/api/commerce/dishes", dishRoutes);
app.use("/api/commerce/cart", cartRoutes);
app.use("/api/commerce/addresses", addressRoutes);
app.use("/api/commerce/orders", orderRoutes);
app.use("/api/commerce/reviews", reviewRoutes);
app.use("/api/commerce/notifications", notificationRoutes);
app.use("/api/commerce/group-orders", groupOrderRoutes);
app.use("/api/commerce/recommendations", recommendationRoutes);
app.use("/api/payments", paymentRoutes);

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "API is Running great",
    timeStamp: new Date().toISOString(),
  });
});

app.get("/ready", (_req, res) => {
  const isReady = mongoose.connection.readyState === 1;
  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    status: isReady ? "ready" : "not_ready",
    database: isReady ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
