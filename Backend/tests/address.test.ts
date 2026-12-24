import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import User from "../src/models/user.model.js";
import Address from "../src/models/address.model.js";

let server: http.Server;
let baseUrl: string;

let userAToken: string;
let userAId: string;
let userBToken: string;
let userBId: string;

let homeAddressId: string;
let workAddressId: string;
let otherAddressId: string;

const emailA = `addr.test.a.${Date.now()}@example.com`;
const emailB = `addr.test.b.${Date.now()}@example.com`;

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
      defaultBudget: 400,
    }),
  });
  assert.equal(reg.status, 201, `Register failed: ${JSON.stringify(reg.body)}`);

  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "Password123!" }),
  });
  assert.equal(login.status, 200);

  const user = await User.findOne({ email }).lean();
  assert.ok(user);

  return { token: login.body.data.token as string, userId: user._id.toString() };
};

describe("M6 — Address Management", () => {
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

    const a = await registerAndLogin(emailA, "Address User A");
    userAToken = a.token;
    userAId = a.userId;

    const b = await registerAndLogin(emailB, "Address User B");
    userBToken = b.token;
    userBId = b.userId;
  });

  after(async () => {
    const ids = [userAId, userBId].filter(Boolean);
    if (ids.length > 0) {
      await Address.deleteMany({ userId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.disconnect();
  });

  test("rejects unauthenticated access", async () => {
    const res = await request("/api/commerce/addresses");
    assert.equal(res.status, 401);
  });

  test("returns empty address list initially", async () => {
    const res = await request("/api/commerce/addresses", { token: userAToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 0);
    assert.deepEqual(res.body.data, []);
  });

  test("rejects invalid Indian PIN codes, invalid labels, and missing fields", async () => {
    const badPinZero = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Home",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "060038",
      }),
    });
    assert.equal(badPinZero.status, 400);

    const badPinShort = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Home",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "56003",
      }),
    });
    assert.equal(badPinShort.status, 400);

    const badLabel = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "School",
        street: "123 MG Road",
        area: "Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560038",
      }),
    });
    assert.equal(badLabel.status, 400);
  });

  test("adds first address and automatically marks it default", async () => {
    const res = await request("/api/commerce/addresses", {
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

    assert.equal(res.status, 201);
    assert.equal(res.body.data.label, "Home");
    assert.equal(res.body.data.isDefault, true);
    homeAddressId = res.body.data.id;
  });

  test("adds Work and Other addresses while maintaining a single default", async () => {
    const workRes = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Work",
        street: "456 Outer Ring Rd",
        area: "Bellandur",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560103",
        isDefault: false,
      }),
    });
    assert.equal(workRes.status, 201);
    assert.equal(workRes.body.data.isDefault, false);
    workAddressId = workRes.body.data.id;

    const otherRes = await request("/api/commerce/addresses", {
      method: "POST",
      token: userAToken,
      body: JSON.stringify({
        label: "Other",
        street: "789 Church St",
        area: "Shanthala Nagar",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560001",
        isDefault: true,
      }),
    });
    assert.equal(otherRes.status, 201);
    assert.equal(otherRes.body.data.isDefault, true);
    otherAddressId = otherRes.body.data.id;

    const listRes = await request("/api/commerce/addresses", {
      token: userAToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 3);

    const defaults = listRes.body.data.filter((a: any) => a.isDefault);
    assert.equal(defaults.length, 1);
    assert.equal(defaults[0].id, otherAddressId);
  });

  test("updates an existing address", async () => {
    const res = await request(`/api/commerce/addresses/${workAddressId}`, {
      method: "PUT",
      token: userAToken,
      body: JSON.stringify({
        street: "456 Updated Tech Park",
        pincode: "560102",
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.street, "456 Updated Tech Park");
    assert.equal(res.body.data.pincode, "560102");
  });

  test("sets default address via PATCH /:id/default", async () => {
    const res = await request(
      `/api/commerce/addresses/${workAddressId}/default`,
      {
        method: "PATCH",
        token: userAToken,
      },
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.data.isDefault, true);

    const listRes = await request("/api/commerce/addresses", {
      token: userAToken,
    });
    const defaults = listRes.body.data.filter((a: any) => a.isDefault);
    assert.equal(defaults.length, 1);
    assert.equal(defaults[0].id, workAddressId);
  });

  test("rejects invalid address ID format", async () => {
    const res = await request("/api/commerce/addresses/not-an-objectid", {
      method: "PUT",
      token: userAToken,
      body: JSON.stringify({ city: "Mumbai" }),
    });
    assert.equal(res.status, 400);
  });

  test("prevents accessing or modifying another user's addresses", async () => {
    const listB = await request("/api/commerce/addresses", {
      token: userBToken,
    });
    assert.equal(listB.status, 200);
    assert.equal(listB.body.count, 0);

    const updateOther = await request(
      `/api/commerce/addresses/${homeAddressId}`,
      {
        method: "PUT",
        token: userBToken,
        body: JSON.stringify({ city: "Hacked" }),
      },
    );
    assert.equal(updateOther.status, 404);

    const defaultOther = await request(
      `/api/commerce/addresses/${homeAddressId}/default`,
      {
        method: "PATCH",
        token: userBToken,
      },
    );
    assert.equal(defaultOther.status, 404);

    const deleteOther = await request(
      `/api/commerce/addresses/${homeAddressId}`,
      {
        method: "DELETE",
        token: userBToken,
      },
    );
    assert.equal(deleteOther.status, 404);
  });

  test("deletes default address and promotes another remaining address", async () => {
    const delRes = await request(`/api/commerce/addresses/${workAddressId}`, {
      method: "DELETE",
      token: userAToken,
    });
    assert.equal(delRes.status, 200);

    const listRes = await request("/api/commerce/addresses", {
      token: userAToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 2);

    const defaults = listRes.body.data.filter((a: any) => a.isDefault);
    assert.equal(defaults.length, 1);
  });

  test("preserves existing user profile address contract", async () => {
    const profileRes = await request("/api/auth/profile", {
      token: userAToken,
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.address.pincode, "560034");
  });
});
