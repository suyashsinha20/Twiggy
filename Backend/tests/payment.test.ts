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
import Payment from "../src/models/payment.model.js";
import Restaurant from "../src/models/restaurant.model.js";
import Dish from "../src/models/dish.model.js";
import {
  computeRazorpaySignature,
  computeWebhookSignature,
} from "../src/services/payment.service.js";

const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "test_razorpay_key_secret";
const WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET || "test_razorpay_webhook_secret";

let server: http.Server;
let baseUrl: string;
let userAToken: string;
let userAId: string;
let userBToken: string;
let userBId: string;
let dishId: string;
let orderId: string;
let orderTotal: number;
let paymentId: string;
let providerOrderId: string;

const emailA = `pay.test.a.${Date.now()}@example.com`;
const emailB = `pay.test.b.${Date.now()}@example.com`;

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
      allergens: [],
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

describe("M9 — Payment Integration", () => {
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

    const a = await registerAndLogin(emailA, "Payment User A");
    userAToken = a.token;
    userAId = a.userId;

    const b = await registerAndLogin(emailB, "Payment User B");
    userBToken = b.token;
    userBId = b.userId;

    const openRestaurant = await Restaurant.findOne({ is_open: true }).lean();
    assert.ok(openRestaurant);
    const dish = await Dish.findOne({
      restaurant_id: openRestaurant.id,
      veg_type: "veg",
    }).lean();
    assert.ok(dish);
    dishId = dish.id;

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
      body: JSON.stringify({ dishId, quantity: 1 }),
    });

    const orderRes = await request("/api/commerce/orders/checkout", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({}),
    });
    assert.equal(orderRes.status, 201);
    orderId = orderRes.body.data.orderId;
    orderTotal = orderRes.body.data.totalAmount;
  });

  after(async () => {
    const ids = [userAId, userBId].filter(Boolean);
    if (ids.length > 0) {
      await Payment.deleteMany({ userId: { $in: ids } });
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

  test("rejects unauthenticated access to payment endpoints", async () => {
    const res = await request("/api/payments/create", {
      method: "POST",
      body: JSON.stringify({ orderId }),
    });
    assert.equal(res.status, 401);
  });

  test("rejects payment creation for nonexistent order", async () => {
    const res = await request("/api/payments/create", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId: "ORD-DOES-NOT-EXIST" }),
    });
    assert.equal(res.status, 404);
  });

  test("creates payment order and reuses active CREATED payment", async () => {
    const res = await request("/api/payments/create", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.amount, orderTotal);
    assert.equal(res.body.data.status, "CREATED");
    assert.equal(res.body.data.currency, "INR");

    paymentId = res.body.data.paymentId;
    providerOrderId = res.body.data.providerOrderId;

    const reused = await request("/api/payments/create", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId }),
    });
    assert.equal(reused.status, 200);
    assert.equal(reused.body.data.paymentId, paymentId);
  });

  test("prevents another user from accessing or refunding the payment", async () => {
    const getB = await request(`/api/payments/${paymentId}`, {
      token: userBToken,
    });
    assert.equal(getB.status, 404);

    const refundB = await request(`/api/payments/${paymentId}/refund`, {
      method: "POST",
      token: userBToken,
    });
    assert.equal(refundB.status, 404);
  });

  test("rejects invalid payment signature and marks payment FAILED", async () => {
    const res = await request("/api/payments/verify", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        orderId,
        providerOrderId,
        providerPaymentId: "pay_bad_001",
        signature: "deadbeef",
      }),
    });
    assert.equal(res.status, 400);

    const fetched = await request(`/api/payments/${paymentId}`, {
      token: userAToken,
    });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.status, "FAILED");
  });

  test("verifies valid payment signature, updates order to PAID/CONFIRMED, and handles duplicates", async () => {
    const createRes = await request("/api/payments/create", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({ orderId }),
    });
    assert.equal(createRes.status, 201);
    paymentId = createRes.body.data.paymentId;
    providerOrderId = createRes.body.data.providerOrderId;

    const providerPaymentId = "pay_valid_001";
    const signature = computeRazorpaySignature(
      providerOrderId,
      providerPaymentId,
      KEY_SECRET,
    );

    const verifyRes = await request("/api/payments/verify", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        orderId,
        providerOrderId,
        providerPaymentId,
        signature,
      }),
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.status, "CAPTURED");

    const orderStatus = await request(`/api/commerce/orders/${orderId}/status`, {
      token: userAToken,
    });
    assert.equal(orderStatus.status, 200);
    assert.equal(orderStatus.body.data.paymentStatus, "PAID");
    assert.equal(orderStatus.body.data.orderStatus, "CONFIRMED");

    const dupVerify = await request("/api/payments/verify", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        orderId,
        providerOrderId,
        providerPaymentId,
        signature,
      }),
    });
    assert.equal(dupVerify.status, 200);
    assert.equal(dupVerify.body.data.status, "CAPTURED");
  });

  test("validates webhook signatures and deduplicates repeated events", async () => {
    const payload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_valid_001",
            order_id: providerOrderId,
          },
        },
      },
    };
    const rawBody = JSON.stringify(payload);
    const validSig = computeWebhookSignature(rawBody, WEBHOOK_SECRET);

    const missingSig = await request("/api/payments/webhook", {
      method: "POST",
      body: rawBody,
    });
    assert.equal(missingSig.status, 401);

    const badSig = await request("/api/payments/webhook", {
      method: "POST",
      headers: { "x-razorpay-signature": "abcdef" },
      body: rawBody,
    });
    assert.equal(badSig.status, 401);

    const first = await request("/api/payments/webhook", {
      method: "POST",
      headers: {
        "x-razorpay-signature": validSig,
        "x-razorpay-event-id": "evt_test_001",
      },
      body: rawBody,
    });
    assert.equal(first.status, 200);
    assert.equal(first.body.data.isDuplicate, false);

    const duplicate = await request("/api/payments/webhook", {
      method: "POST",
      headers: {
        "x-razorpay-signature": validSig,
        "x-razorpay-event-id": "evt_test_001",
      },
      body: rawBody,
    });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.data.isDuplicate, true);
  });

  test("allows refund only after order cancellation and deduplicates repeat refund", async () => {
    const earlyRefund = await request(`/api/payments/${paymentId}/refund`, {
      method: "POST",
      token: userAToken,
    });
    assert.equal(earlyRefund.status, 400);

    const cancelRes = await request(`/api/commerce/orders/${orderId}/cancel`, {
      method: "PATCH",
      token: userAToken,
    });
    assert.equal(cancelRes.status, 200);

    const refundRes = await request(`/api/payments/${paymentId}/refund`, {
      method: "POST",
      token: userAToken,
    });
    assert.equal(refundRes.status, 200);
    assert.equal(refundRes.body.data.status, "REFUNDED");
    assert.ok(refundRes.body.data.refundId);

    const statusRes = await request(`/api/commerce/orders/${orderId}/status`, {
      token: userAToken,
    });
    assert.equal(statusRes.body.data.paymentStatus, "REFUNDED");

    const dupRefund = await request(`/api/payments/${paymentId}/refund`, {
      method: "POST",
      token: userAToken,
    });
    assert.equal(dupRefund.status, 200);
    assert.equal(dupRefund.body.data.status, "REFUNDED");
  });
});
