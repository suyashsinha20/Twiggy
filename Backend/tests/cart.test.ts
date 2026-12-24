import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import User from "../src/models/user.model.js";
import Cart from "../src/models/cart.model.js";
import Restaurant from "../src/models/restaurant.model.js";
import Dish from "../src/models/dish.model.js";

let server: http.Server;
let baseUrl: string;
let authToken: string;
let testUserId: string;

let openRestaurantId: string;
let otherOpenRestaurantId: string;
let closedRestaurantDishId: string;
let validVegDish: { id: string; price: number; name: string; restaurant_id: string };
let otherRestaurantVegDishId: string;
let nonVegDishId: string;
let peanutDishId: string;

const testEmail = `cart.test.${Date.now()}@example.com`;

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

describe("M5 — Cart Management System", () => {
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

    // Register test user (veg, peanut allergen)
    const reg = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Cart Test User",
        email: testEmail,
        password: "Password123!",
        address: {
          street: "123 MG Road",
          area: "Indiranagar",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560038",
        },
        dietaryPreference: "veg",
        allergens: ["peanut"],
        defaultBudget: 500,
      }),
    });

    assert.equal(reg.status, 201, `Register failed: ${JSON.stringify(reg.body)}`);

    const login = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: testEmail,
        password: "Password123!",
      }),
    });

    assert.equal(login.status, 200, `Login failed: ${JSON.stringify(login.body)}`);
    authToken = login.body.data.token;

    const user = await User.findOne({ email: testEmail }).lean();
    assert.ok(user, "Test user should exist in DB");
    testUserId = user._id.toString();

    // Locate seeded restaurants & dishes for test cases
    const openRestaurants = await Restaurant.find({ is_open: true })
      .limit(2)
      .lean();
    assert.ok(
      openRestaurants.length >= 2,
      "Expected at least 2 open restaurants in DB",
    );
    openRestaurantId = openRestaurants[0].id;
    otherOpenRestaurantId = openRestaurants[1].id;

    const vegDish = await Dish.findOne({
      restaurant_id: openRestaurantId,
      veg_type: "veg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(vegDish, "Expected a veg dish without peanut in open restaurant");
    validVegDish = {
      id: vegDish.id,
      price: vegDish.price,
      name: vegDish.name,
      restaurant_id: vegDish.restaurant_id,
    };

    const otherVegDish = await Dish.findOne({
      restaurant_id: otherOpenRestaurantId,
      veg_type: "veg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(otherVegDish, "Expected a veg dish in second open restaurant");
    otherRestaurantVegDishId = otherVegDish.id;

    const closedRestaurant = await Restaurant.findOne({ is_open: false }).lean();
    assert.ok(closedRestaurant, "Expected at least 1 closed restaurant in DB");
    const closedDish = await Dish.findOne({
      restaurant_id: closedRestaurant.id,
    }).lean();
    assert.ok(closedDish, "Expected a dish in closed restaurant");
    closedRestaurantDishId = closedDish.id;

    const openRestaurantIds = (
      await Restaurant.find({ is_open: true }).select("id").lean()
    ).map((r) => r.id);

    const nonVegDish = await Dish.findOne({
      restaurant_id: { $in: openRestaurantIds },
      veg_type: "nonveg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(nonVegDish, "Expected a nonveg dish in an open restaurant");
    nonVegDishId = nonVegDish.id;

    const peanutDish = await Dish.findOne({
      restaurant_id: { $in: openRestaurantIds },
      veg_type: "veg",
      allergens: "peanut",
    }).lean();
    assert.ok(peanutDish, "Expected a veg dish with peanut allergen in an open restaurant");
    peanutDishId = peanutDish.id;
  });

  after(async () => {
    if (testUserId) {
      await Cart.deleteMany({ userId: testUserId });
      await User.deleteOne({ _id: testUserId });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.disconnect();
  });

  test("rejects unauthenticated access to cart", async () => {
    const res = await request("/api/commerce/cart");
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test("returns empty cart initially", async () => {
    const res = await request("/api/commerce/cart", { token: authToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.deepEqual(res.body.data, { items: [], subtotal: 0 });
  });

  test("rejects invalid quantity on add", async () => {
    const resZero = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 0 }),
    });
    assert.equal(resZero.status, 400);

    const resFloat = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 1.5 }),
    });
    assert.equal(resFloat.status, 400);
  });

  test("rejects nonexistent dish", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: "D99999", quantity: 1 }),
    });
    assert.equal(res.status, 404);
  });

  test("rejects dish from closed restaurant", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: closedRestaurantDishId, quantity: 1 }),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /closed/i);
  });

  test("rejects dish violating dietary preference", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: nonVegDishId, quantity: 1 }),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /vegetarian/i);
  });

  test("rejects dish containing restricted allergen", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: peanutDishId, quantity: 1 }),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /allergen/i);
  });

  test("adds valid dish and calculates server-side prices", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 2 }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.items.length, 1);
    assert.deepEqual(res.body.data.items[0], {
      dishId: validVegDish.id,
      restaurantId: validVegDish.restaurant_id,
      name: validVegDish.name,
      quantity: 2,
      unitPrice: validVegDish.price,
      totalPrice: validVegDish.price * 2,
    });
    assert.equal(res.body.data.subtotal, validVegDish.price * 2);
  });

  test("increments quantity when adding same dish again", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 1 }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.items[0].quantity, 3);
    assert.equal(res.body.data.subtotal, validVegDish.price * 3);
  });

  test("prevents mixing dishes from different restaurants", async () => {
    const res = await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: otherRestaurantVegDishId, quantity: 1 }),
    });

    assert.equal(res.status, 409);
    assert.match(res.body.message, /another restaurant/i);
  });

  test("updates item quantity and recalculates subtotal", async () => {
    const res = await request(`/api/commerce/cart/update/${validVegDish.id}`, {
      method: "PUT",
      token: authToken,
      body: JSON.stringify({ quantity: 4 }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.items[0].quantity, 4);
    assert.equal(res.body.data.items[0].totalPrice, validVegDish.price * 4);
    assert.equal(res.body.data.subtotal, validVegDish.price * 4);
  });

  test("rejects invalid quantity or missing item on update", async () => {
    const invalidQty = await request(
      `/api/commerce/cart/update/${validVegDish.id}`,
      {
        method: "PUT",
        token: authToken,
        body: JSON.stringify({ quantity: 0 }),
      },
    );
    assert.equal(invalidQty.status, 400);

    const missingItem = await request("/api/commerce/cart/update/D99999", {
      method: "PUT",
      token: authToken,
      body: JSON.stringify({ quantity: 2 }),
    });
    assert.equal(missingItem.status, 404);
  });

  test("removes individual item from cart", async () => {
    const res = await request(`/api/commerce/cart/remove/${validVegDish.id}`, {
      method: "DELETE",
      token: authToken,
    });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { items: [], subtotal: 0 });

    const removeAgain = await request(
      `/api/commerce/cart/remove/${validVegDish.id}`,
      {
        method: "DELETE",
        token: authToken,
      },
    );
    assert.equal(removeAgain.status, 404);
  });

  test("clears cart completely", async () => {
    await request("/api/commerce/cart/add", {
      method: "POST",
      token: authToken,
      body: JSON.stringify({ dishId: validVegDish.id, quantity: 2 }),
    });

    const cleared = await request("/api/commerce/cart/clear", {
      method: "DELETE",
      token: authToken,
    });

    assert.equal(cleared.status, 200);
    assert.deepEqual(cleared.body.data, { items: [], subtotal: 0 });

    const fetched = await request("/api/commerce/cart", { token: authToken });
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.body.data, { items: [], subtotal: 0 });
  });
});
