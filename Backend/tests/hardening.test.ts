import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import { loadEnv, resetEnvCacheForTest } from "../src/config/env.js";
import { createRateLimiter } from "../src/middleware/rateLimit.middleware.js";
import User from "../src/models/user.model.js";
import Address from "../src/models/address.model.js";
import Cart from "../src/models/cart.model.js";
import Order from "../src/models/order.model.js";
import Payment from "../src/models/payment.model.js";
import Notification from "../src/models/notification.model.js";
import GroupOrder from "../src/models/group-order.model.js";
import Restaurant from "../src/models/restaurant.model.js";
import Dish from "../src/models/dish.model.js";
import {
  computeRazorpaySignature,
  computeWebhookSignature,
} from "../src/services/payment.service.js";

let server: http.Server;
let baseUrl: string;
let userToken: string;
let userId: string;
let openRestaurantId: string;
let safeVegDishId: string;
let peanutVegDishId: string;

const email = `hardening.test.${Date.now()}@example.com`;

const request = async (
  path: string,
  options: RequestInit & { token?: string } = {},
) => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // keep raw text
  }
  return { status: res.status, body, headers: res.headers };
};

describe("Production Hardening & Concurrency Suite", () => {
  before(async () => {
    await connectDB();

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    const reg = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Hardening User",
        email,
        password: "Password123!",
        address: {
          street: "123 MG Road",
          area: "Indiranagar",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
        },
        dietaryPreference: "veg",
        allergens: ["PEANUT"],
        defaultBudget: 500,
      }),
    });
    assert.equal(reg.status, 201);
    assert.deepEqual(reg.body.data.user.allergens, ["peanut"]);

    const login = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password: "Password123!" }),
    });
    assert.equal(login.status, 200);
    userToken = login.body.data.token;

    const user = await User.findOne({ email }).lean();
    assert.ok(user);
    userId = user._id.toString();

    await request("/api/commerce/addresses", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({
        label: "Home",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560038",
      }),
    });

    const openIds = (
      await Restaurant.find({ is_open: true }).select("id").lean()
    ).map((r) => r.id);

    const peanutDish = await Dish.findOne({
      restaurant_id: { $in: openIds },
      veg_type: "veg",
      allergens: "peanut",
    }).lean();
    assert.ok(peanutDish);
    openRestaurantId = peanutDish.restaurant_id;
    peanutVegDishId = peanutDish.id;

    const safeDish = await Dish.findOne({
      restaurant_id: openRestaurantId,
      veg_type: "veg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(safeDish);
    safeVegDishId = safeDish.id;
  });

  after(async () => {
    if (userId) {
      await Payment.deleteMany({ userId });
      await Order.deleteMany({ userId });
      await Notification.deleteMany({ userId });
      await GroupOrder.deleteMany({ ownerId: userId });
      await Cart.deleteMany({ userId });
      await Address.deleteMany({ userId });
      await User.deleteOne({ _id: userId });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.disconnect();
    resetEnvCacheForTest();
  });

  test("returns JSON 404 for unknown routes", async () => {
    const res = await request("/api/does-not-exist");
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  test("returns JSON 400 for malformed JSON payload", async () => {
    const res = await request("/api/auth/login", {
      method: "POST",
      body: "{bad json",
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /malformed json/i);
  });

  test("rejects oversized request bodies with 413", async () => {
    const huge = "x".repeat(1.5 * 1024 * 1024);
    const res = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "a@b.com", password: huge }),
    });
    assert.equal(res.status, 413);
    assert.equal(res.body.success, false);
  });

  test("enforces CORS allowlist when CORS_ORIGIN is configured", async () => {
    const prev = process.env.CORS_ORIGIN;
    process.env.CORS_ORIGIN = "https://allowed.twiggy.example";
    resetEnvCacheForTest();

    try {
      const blocked = await request("/health", {
        headers: { Origin: "https://evil.example" },
      });
      assert.equal(blocked.status, 403);

      const allowed = await request("/health", {
        headers: { Origin: "https://allowed.twiggy.example" },
      });
      assert.equal(allowed.status, 200);
    } finally {
      if (prev === undefined) {
        delete process.env.CORS_ORIGIN;
      } else {
        process.env.CORS_ORIGIN = prev;
      }
      resetEnvCacheForTest();
    }
  });

  test("enforces rate limiting with 429 and Retry-After header", async () => {
    const limiterApp = express();
    limiterApp.get(
      "/limited",
      createRateLimiter({ windowMs: 60_000, max: 2 }),
      (_req, res) => res.status(200).json({ ok: true }),
    );
    const limiterServer = await new Promise<http.Server>((resolve) => {
      const s = limiterApp.listen(0, () => resolve(s));
    });
    try {
      const addr = limiterServer.address() as { port: number };
      const url = `http://127.0.0.1:${addr.port}/limited`;
      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url)).status, 200);
      const third = await fetch(url);
      assert.equal(third.status, 429);
      assert.ok(third.headers.get("retry-after"));
    } finally {
      await new Promise<void>((resolve) => limiterServer.close(() => resolve()));
    }
  });

  test("exposes /health liveness and /ready database readiness endpoints", async () => {
    const health = await request("/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.success, true);

    const ready = await request("/ready");
    assert.equal(ready.status, 200);
    assert.equal(ready.body.status, "ready");
    assert.equal(ready.body.database, "connected");
  });

  test("validates restaurant and dish query parameters with Zod", async () => {
    const badRest = await request("/api/commerce/restaurants?minRating=abc");
    assert.equal(badRest.status, 400);

    const badBand = await request("/api/commerce/restaurants?price_band=9");
    assert.equal(badBand.status, 400);

    const badDish = await request("/api/commerce/dishes?spice_level=0");
    assert.equal(badDish.status, 400);
  });

  test("rejects invalid Indian PIN starting with 0 on registration", async () => {
    const res = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Bad Pin",
        email: `badpin.${Date.now()}@example.com`,
        password: "Password123!",
        address: {
          street: "1 St",
          area: "Area",
          city: "City",
          state: "State",
          pincode: "012345",
        },
      }),
    });
    assert.equal(res.status, 400);
  });

  test("enforces allergen checks on group-order add and revalidates on checkout", async () => {
    const grp = await request("/api/commerce/group-orders", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ restaurantId: openRestaurantId }),
    });
    assert.equal(grp.status, 201);
    const groupId = grp.body.data.groupId;

    // Direct allergen violation rejected on add
    const addBad = await request(`/api/commerce/group-orders/${groupId}/items`, {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ dishId: peanutVegDishId, quantity: 1 }),
    });
    assert.equal(addBad.status, 400);
    assert.match(addBad.body.message, /allergen/i);

    // Add safe dish, then mutate user allergens to match dish and verify checkout rejects it
    const safeDishDoc = await Dish.findOne({ id: safeVegDishId }).lean();
    assert.ok(safeDishDoc);
    const addGood = await request(`/api/commerce/group-orders/${groupId}/items`, {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ dishId: safeVegDishId, quantity: 1 }),
    });
    assert.equal(addGood.status, 200);

    if (safeDishDoc.allergens.length > 0) {
      await User.updateOne(
        { _id: userId },
        { $set: { allergens: safeDishDoc.allergens } },
      );
      try {
        const checkoutBlocked = await request(
          `/api/commerce/group-orders/${groupId}/checkout`,
          { method: "POST", token: userToken, body: JSON.stringify({}) },
        );
        assert.equal(checkoutBlocked.status, 400);
        assert.match(checkoutBlocked.body.message, /allergen/i);
      } finally {
        await User.updateOne({ _id: userId }, { $set: { allergens: ["peanut"] } });
      }
    }
  });

  test("prevents duplicate orders during concurrent group checkout", async () => {
    const grp = await request("/api/commerce/group-orders", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ restaurantId: openRestaurantId }),
    });
    assert.equal(grp.status, 201);
    const groupId = grp.body.data.groupId;

    await request(`/api/commerce/group-orders/${groupId}/items`, {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ dishId: safeVegDishId, quantity: 1 }),
    });

    const [r1, r2] = await Promise.all([
      request(`/api/commerce/group-orders/${groupId}/checkout`, {
        method: "POST",
        token: userToken,
        body: JSON.stringify({}),
      }),
      request(`/api/commerce/group-orders/${groupId}/checkout`, {
        method: "POST",
        token: userToken,
        body: JSON.stringify({}),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.equal(statuses[0], 201);
    assert.ok(statuses[1] === 409 || statuses[1] === 500 || statuses[1] === 400);
    const createdOrders = await Order.countDocuments({
      userId,
      restaurantId: openRestaurantId,
    });
    assert.equal(createdOrders, 1);
  });

  test("prevents duplicate payments, duplicate webhooks, double cancel, and double refund under concurrency", async () => {
    const env = loadEnv();

    // Place a fresh order
    await request("/api/commerce/cart/add", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({ dishId: safeVegDishId, quantity: 1 }),
    });
    const orderRes = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({}),
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.body.data.orderId;

    // Concurrent payment creation
    const [p1, p2] = await Promise.all([
      request("/api/payments/create", {
        method: "POST",
        token: userToken,
        body: JSON.stringify({ orderId }),
      }),
      request("/api/payments/create", {
        method: "POST",
        token: userToken,
        body: JSON.stringify({ orderId }),
      }),
    ]);
    assert.ok(p1.status === 200 || p1.status === 201);
    assert.ok(p2.status === 200 || p2.status === 201);
    assert.equal(p1.body.data.paymentId, p2.body.data.paymentId);

    const paymentId = p1.body.data.paymentId;
    const providerOrderId = p1.body.data.providerOrderId;
    const createdCount = await Payment.countDocuments({
      orderId,
      status: "CREATED",
    });
    assert.equal(createdCount, 1);

    // Concurrent webhook delivery
    const payload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: { id: "pay_conc_001", order_id: providerOrderId },
        },
      },
    };
    const rawBody = JSON.stringify(payload);
    const sig = computeWebhookSignature(rawBody, env.RAZORPAY_WEBHOOK_SECRET);
    const [w1, w2] = await Promise.all([
      request("/api/payments/webhook", {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_conc_001",
        },
        body: rawBody,
      }),
      request("/api/payments/webhook", {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_conc_001",
        },
        body: rawBody,
      }),
    ]);
    assert.equal(w1.status, 200);
    assert.equal(w2.status, 200);
    const dupFlags = [w1.body.data.isDuplicate, w2.body.data.isDuplicate].sort();
    assert.deepEqual(dupFlags, [false, true]);

    // Ensure payment is captured (via verify in case webhook raced before capture save)
    const verifySig = computeRazorpaySignature(
      providerOrderId,
      "pay_conc_001",
      env.RAZORPAY_KEY_SECRET,
    );
    await request("/api/payments/verify", {
      method: "POST",
      token: userToken,
      body: JSON.stringify({
        orderId,
        providerOrderId,
        providerPaymentId: "pay_conc_001",
        signature: verifySig,
      }),
    });

    // Concurrent cancel attempts
    const [c1, c2] = await Promise.all([
      request(`/api/commerce/orders/${orderId}/cancel`, {
        method: "PATCH",
        token: userToken,
      }),
      request(`/api/commerce/orders/${orderId}/cancel`, {
        method: "PATCH",
        token: userToken,
      }),
    ]);
    const cancelStatuses = [c1.status, c2.status].sort((a, b) => a - b);
    assert.deepEqual(cancelStatuses, [200, 409]);

    // Concurrent refund attempts
    const [rf1, rf2] = await Promise.all([
      request(`/api/payments/${paymentId}/refund`, {
        method: "POST",
        token: userToken,
      }),
      request(`/api/payments/${paymentId}/refund`, {
        method: "POST",
        token: userToken,
      }),
    ]);
    assert.equal(rf1.status, 200);
    assert.equal(rf2.status, 200);
    assert.equal(rf1.body.data.refundId, rf2.body.data.refundId);
  });
});
