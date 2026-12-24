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
import Review from "../src/models/review.model.js";
import Notification from "../src/models/notification.model.js";
import GroupOrder from "../src/models/group-order.model.js";
import Restaurant from "../src/models/restaurant.model.js";
import Dish from "../src/models/dish.model.js";

let server: http.Server;
let baseUrl: string;

let userAToken: string;
let userAId: string;
let userBToken: string;
let userBId: string;

let openRestaurantId: string;
let origRestaurantRating: number;
let vegDishId: string;
let origDishRating: number;
let orderId: string;
let reviewId: string;
let groupId: string;
let inviteCode: string;

const emailA = `m1014.a.${Date.now()}@example.com`;
const emailB = `m1014.b.${Date.now()}@example.com`;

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

describe("M10–M14 — Order History, Reviews, Notifications, Group Orders & Recommendations", () => {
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

    const a = await registerAndLogin(emailA, "User A");
    userAToken = a.token;
    userAId = a.userId;

    const b = await registerAndLogin(emailB, "User B");
    userBToken = b.token;
    userBId = b.userId;

    const restaurant = await Restaurant.findOne({ is_open: true }).lean();
    assert.ok(restaurant);
    openRestaurantId = restaurant.id;
    origRestaurantRating = restaurant.rating;

    const dish = await Dish.findOne({
      restaurant_id: openRestaurantId,
      veg_type: "veg",
      allergens: { $nin: ["peanut"] },
    }).lean();
    assert.ok(dish);
    vegDishId = dish.id;
    origDishRating = dish.rating;

    await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Home",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560038",
      }),
    });

    await request("/api/commerce/cart/add", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ dishId: vegDishId, quantity: 2 }),
    });

    const checkout = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({}),
    });
    assert.equal(checkout.status, 201);
    orderId = checkout.body.data.orderId;
  });

  after(async () => {
    const ids = [userAId, userBId].filter(Boolean);
    if (ids.length > 0) {
      await Review.deleteMany({ userId: { $in: ids } });
      await Notification.deleteMany({ userId: { $in: ids } });
      await GroupOrder.deleteMany({ ownerId: { $in: ids } });
      await Order.deleteMany({ userId: { $in: ids } });
      await Cart.deleteMany({ userId: { $in: ids } });
      await Address.deleteMany({ userId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
    if (openRestaurantId) {
      await Restaurant.updateOne(
        { id: openRestaurantId },
        { $set: { rating: origRestaurantRating } },
      );
    }
    if (vegDishId) {
      await Dish.updateOne({ id: vegDishId }, { $set: { rating: origDishRating } });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.disconnect();
  });

  // M10
  test("M10: paginates order history, computes stats, and supports reorder", async () => {
    const listRes = await request("/api/commerce/orders?page=1&limit=5&status=PLACED", {
      token: userAToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.pagination.page, 1);
    assert.equal(listRes.body.pagination.limit, 5);
    assert.equal(listRes.body.count, 1);

    const statsRes = await request("/api/commerce/orders/stats", {
      token: userAToken,
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.data.totalOrders, 1);
    assert.ok(statsRes.body.data.totalSpent > 0);
    assert.equal(statsRes.body.data.frequentDishes[0].dishId, vegDishId);

    const reorderRes = await request(`/api/commerce/orders/${orderId}/reorder`, {
      method: "POST",
      token: userAToken,
    });
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.body.data.items[0].dishId, vegDishId);
    assert.equal(reorderRes.body.data.items[0].quantity, 2);
  });

  // M11
  test("M11: enforces delivered-order requirement, CRUD, and duplicate review prevention", async () => {
    const earlyReview = await request("/api/commerce/reviews", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId, rating: 5, comment: "Great!" }),
    });
    assert.equal(earlyReview.status, 400);

    await Order.updateOne({ orderId }, { $set: { orderStatus: "DELIVERED" } });

    const created = await request("/api/commerce/reviews", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        orderId,
        dishId: vegDishId,
        rating: 4,
        comment: "Tasty dish!",
      }),
    });
    assert.equal(created.status, 201);
    reviewId = created.body.data.id;

    const dup = await request("/api/commerce/reviews", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId, dishId: vegDishId, rating: 5 }),
    });
    assert.equal(dup.status, 409);

    const dishReviews = await request(`/api/commerce/dishes/${vegDishId}/reviews`);
    assert.equal(dishReviews.status, 200);
    assert.equal(dishReviews.body.count, 1);

    const foreignEdit = await request(`/api/commerce/reviews/${reviewId}`, {
      method: "PUT",
      token: userBToken,
      body: JSON.stringify({ rating: 1 }),
    });
    assert.equal(foreignEdit.status, 404);

    const edited = await request(`/api/commerce/reviews/${reviewId}`, {
      method: "PUT",
      token: userAToken,
      body: JSON.stringify({ rating: 5, comment: "Even better!" }),
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.rating, 5);

    const deleted = await request(`/api/commerce/reviews/${reviewId}`, {
      method: "DELETE",
      token: userAToken,
    });
    assert.equal(deleted.status, 200);
  });

  // M12
  test("M12: creates order notification and supports mark read / read-all", async () => {
    const listRes = await request("/api/commerce/notifications?unreadOnly=true", {
      token: userAToken,
    });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.count >= 1);
    const firstNotifId = listRes.body.data[0].id;
    assert.equal(listRes.body.data[0].type, "ORDER_PLACED");

    const markOne = await request(
      `/api/commerce/notifications/${firstNotifId}/read`,
      { method: "PATCH", token: userAToken },
    );
    assert.equal(markOne.status, 200);
    assert.equal(markOne.body.data.isRead, true);

    const markAll = await request("/api/commerce/notifications/read-all", {
      method: "PATCH",
      token: userAToken,
    });
    assert.equal(markAll.status, 200);
  });

  // M13
  test("M13: supports collaborative group cart lifecycle and ownership checks", async () => {
    const createRes = await request("/api/commerce/group-orders", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ restaurantId: openRestaurantId }),
    });
    assert.equal(createRes.status, 201);
    groupId = createRes.body.data.groupId;
    inviteCode = createRes.body.data.inviteCode;

    // Non-member cannot view
    const blocked = await request(`/api/commerce/group-orders/${groupId}`, {
      token: userBToken,
    });
    assert.equal(blocked.status, 403);

    // Join via invite code
    const joinRes = await request("/api/commerce/group-orders/join", {
      method: "POST",
      token: userBToken,
      body: JSON.stringify({ inviteCode }),
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.data.members.length, 2);

    // Both members add items
    const addA = await request(`/api/commerce/group-orders/${groupId}/items`, {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ dishId: vegDishId, quantity: 1 }),
    });
    assert.equal(addA.status, 200);

    const addB = await request(`/api/commerce/group-orders/${groupId}/items`, {
      method: "POST",
      token: userBToken,
      body: JSON.stringify({ dishId: vegDishId, quantity: 1 }),
    });
    assert.equal(addB.status, 200);
    assert.equal(addB.body.data.items.length, 2);

    // Non-owner cannot lock or checkout
    const lockB = await request(`/api/commerce/group-orders/${groupId}/lock`, {
      method: "PATCH",
      token: userBToken,
    });
    assert.equal(lockB.status, 403);

    const lockA = await request(`/api/commerce/group-orders/${groupId}/lock`, {
      method: "PATCH",
      token: userAToken,
    });
    assert.equal(lockA.status, 200);
    assert.equal(lockA.body.data.status, "LOCKED");

    const checkoutRes = await request(
      `/api/commerce/group-orders/${groupId}/checkout`,
      { method: "POST", token: userAToken, body: JSON.stringify({}) },
    );
    assert.equal(checkoutRes.status, 201);
    assert.equal(checkoutRes.body.data.group.status, "CHECKED_OUT");
    assert.ok(checkoutRes.body.data.order.orderId);
  });

  // M14
  test("M14: returns deterministic popular, trending, and personalized recommendations", async () => {
    const popular = await request("/api/commerce/recommendations/popular?limit=5");
    assert.equal(popular.status, 200);
    assert.ok(popular.body.count > 0 && popular.body.count <= 5);

    const trending = await request("/api/commerce/recommendations/trending?limit=5");
    assert.equal(trending.status, 200);
    assert.ok(trending.body.count > 0 && trending.body.count <= 5);

    const unauthPers = await request("/api/commerce/recommendations/personalized");
    assert.equal(unauthPers.status, 401);

    const personalized = await request(
      "/api/commerce/recommendations/personalized?limit=5",
      { token: userAToken },
    );
    assert.equal(personalized.status, 200);
    assert.ok(personalized.body.count > 0);
    for (const dish of personalized.body.data) {
      assert.equal(dish.veg_type, "veg");
      assert.ok(dish.price <= 500);
      assert.ok(!dish.allergens.includes("peanut"));
    }
  });
});
