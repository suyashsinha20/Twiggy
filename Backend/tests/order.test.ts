import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import User from "../src/models/user.model.js";
import Address from "../src/models/address.model.js";
import Cart from "../src/models/cart.model.js";
import Order from "../src/models/order.model.js";
import Restaurant from "../src/models/restaurant.model.js";
import Dish from "../src/models/dish.model.js";

let server: http.Server;
let baseUrl: string;

let userAToken: string;
let userAId: string;
let userBToken: string;
let userBId: string;

let userAAddressId: string;
let userBAddressId: string;
let validVegDish: { id: string; price: number; name: string; restaurant_id: string };
let placedOrderId: string;
const idempotencyKey = `idem-${Date.now()}`;

const emailA = `order.test.a.${Date.now()}@example.com`;
const emailB = `order.test.b.${Date.now()}@example.com`;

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

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  const body = (await res.json()) as any;
  return { status: res.status, body };
};

const registerAndLogin = async (email: string, name: string) => {
  const reg = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name,
      email,
      password: "Password123!",
      address: {
        street: "100 Profile St",
        area: "Koramangala",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560034",
      },
      dietaryPreference: "veg",
      allergens: ["peanut"],
      defaultBudget: 500,
    }),
  });
  assert.equal(reg.status, 201);

  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "Password123!" }),
  });
  assert.equal(login.status, 200);

  const user = await User.findOne({ email }).lean();
  assert.ok(user);

  return { token: login.body.data.token as string, userId: user._id.toString() };
};

describe("M7 — Checkout and Order Management", () => {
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

    const a = await registerAndLogin(emailA, "Order User A");
    userAToken = a.token;
    userAId = a.userId;

    const b = await registerAndLogin(emailB, "Order User B");
    userBToken = b.token;
    userBId = b.userId;

    const addrB = await request("/api/commerce/addresses", {
      method: "POST",
      token: userBToken,
      body: JSON.stringify({
        label: "Home",
        street: "99 B Street",
        area: "HSR",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560102",
      }),
    });
    assert.equal(addrB.status, 201);
    userBAddressId = addrB.body.data.id;

    const openRestaurant = await Restaurant.findOne({ is_open: true }).lean();
    assert.ok(openRestaurant, "Expected at least 1 open restaurant");

    const dish = await Dish.findOne({
      restaurant_id: openRestaurant.id,
      veg_type: "veg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(dish, "Expected a veg dish without peanut allergen");

    validVegDish = {
      id: dish.id,
      price: dish.price,
      name: dish.name,
      restaurant_id: dish.restaurant_id,
    };
  });

  after(async () => {
    const ids = [userAId, userBId].filter(Boolean);
    if (ids.length > 0) {
      await Order.deleteMany({ userId: { $in: ids } });
      await Cart.deleteMany({ userId: { $in: ids } });
      await Address.deleteMany({ userId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.disconnect();
  });

  test("rejects unauthenticated access to orders", async () => {
    const res = await request("/api/commerce/orders");
    assert.equal(res.status, 401);
  });

  test("rejects checkout when cart is empty", async () => {
    const res = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /empty/i);
  });

  test("rejects checkout when no delivery address exists", async () => {
    const addRes = await request("/api/commerce/cart/add", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 2 }),
    });
    assert.equal(addRes.status, 200);

    const res = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /address/i);
  });

  test("rejects checkout with invalid or another user's addressId", async () => {
    const invalidRes = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ addressId: "invalid-id" }),
    });
    assert.equal(invalidRes.status, 400);

    const foreignRes = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ addressId: userBAddressId }),
    });
    assert.equal(foreignRes.status, 404);
  });

  test("places order transactionally, calculates totals server-side, and clears cart", async () => {
    const addrA = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Home",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560038",
        landmark: "Near Metro",
      }),
    });
    assert.equal(addrA.status, 201);
    userAAddressId = addrA.body.data.id;

    const res = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        addressId: userAAddressId,
        idempotencyKey,
      }),
    });

    assert.equal(res.status, 201, `Checkout failed: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.success, true);

    const order = res.body.data;
    placedOrderId = order.orderId;
    const expectedSubtotal = Math.round(validVegDish.price * 2 * 100) / 100;
    const expectedDeliveryFee = 40;
    const expectedTax = Math.round(expectedSubtotal * 0.05 * 100) / 100;
    const expectedTotal =
      Math.round((expectedSubtotal + expectedDeliveryFee + expectedTax) * 100) /
      100;

    assert.equal(order.restaurantId, validVegDish.restaurant_id);
    assert.equal(order.subtotal, expectedSubtotal);
    assert.equal(order.deliveryFee, expectedDeliveryFee);
    assert.equal(order.tax, expectedTax);
    assert.equal(order.totalAmount, expectedTotal);
    assert.equal(order.paymentStatus, "PENDING");
    assert.equal(order.orderStatus, "PLACED");
    assert.equal(order.deliveryAddress.pincode, "560038");

    const cartRes = await request("/api/commerce/cart", { token: userAToken });
    assert.equal(cartRes.status, 200);
    assert.deepEqual(cartRes.body.data, { items: [], subtotal: 0 });
  });

  test("prevents duplicate order submission for the same idempotencyKey", async () => {
    const dupRes = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        addressId: userAAddressId,
        idempotencyKey,
      }),
    });

    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.data.orderId, placedOrderId);

    const listRes = await request("/api/commerce/orders", { token: userAToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);
  });

  test("retrieves order details and status", async () => {
    const detailRes = await request(`/api/commerce/orders/${placedOrderId}`, {
      token: userAToken,
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.orderId, placedOrderId);

    const statusRes = await request(
      `/api/commerce/orders/${placedOrderId}/status`,
      { token: userAToken },
    );
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.orderStatus, "PLACED");
    assert.equal(statusRes.body.data.paymentStatus, "PENDING");
  });

  test("prevents another user from accessing, tracking, or cancelling the order", async () => {
    const detailB = await request(`/api/commerce/orders/${placedOrderId}`, {
      token: userBToken,
    });
    assert.equal(detailB.status, 404);

    const statusB = await request(
      `/api/commerce/orders/${placedOrderId}/status`,
      { token: userBToken },
    );
    assert.equal(statusB.status, 404);

    const cancelB = await request(
      `/api/commerce/orders/${placedOrderId}/cancel`,
      { method: "PATCH", token: userBToken },
    );
    assert.equal(cancelB.status, 404);
  });

  test("cancels a PLACED order and rejects duplicate cancellation", async () => {
    const cancelRes = await request(
      `/api/commerce/orders/${placedOrderId}/cancel`,
      { method: "PATCH", token: userAToken },
    );
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.orderStatus, "CANCELLED");

    const cancelAgain = await request(
      `/api/commerce/orders/${placedOrderId}/cancel`,
      { method: "PATCH", token: userAToken },
    );
    assert.equal(cancelAgain.status, 409);
  });
});
