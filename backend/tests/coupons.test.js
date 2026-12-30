// Tests for evaluateCoupon() and POST /api/coupons/validate in
// backend/src/routes/coupons.js. evaluateCoupon is shared by the checkout
// preview and by order creation, so a bug here either shows customers the
// wrong discount or charges them a different amount than they were shown.
// Real route code against an in-memory coupon table — no live MySQL.
// Run with: npm test (from the backend folder).

const request = require("supertest");
const express = require("express");

jest.mock("../src/lib/prisma", () => {
  const coupons = [];
  return {
    prisma: {
      __state: { coupons },
      coupon: {
        findUnique: jest.fn(async ({ where }) => coupons.find((c) => c.code === where.code) || null),
        findMany: jest.fn(async ({ where }) => coupons.filter((c) => c.isActive === where.isActive)),
      },
    },
  };
});

let db, evaluateCoupon, app;

const future = () => new Date(Date.now() + 7 * 86400000);
const past = () => new Date(Date.now() - 86400000);

function addCoupon(overrides = {}) {
  const coupon = {
    id: "c1",
    code: "SAVE10",
    type: "PERCENT",
    value: 10,
    minOrderValue: null,
    maxDiscount: null,
    usageLimit: null,
    timesUsed: 0,
    expiresAt: null,
    isActive: true,
    ...overrides,
  };
  db.__state.coupons.push(coupon);
  return coupon;
}

beforeEach(() => {
  jest.resetModules();
  process.env.INTERNAL_API_SECRET = "test-secret";
  db = require("../src/lib/prisma").prisma;
  const router = require("../src/routes/coupons");
  evaluateCoupon = router.evaluateCoupon;
  app = express();
  app.use(express.json());
  app.use("/api/coupons", router);
});

describe("evaluateCoupon — rejections", () => {
  test("empty / missing code", async () => {
    expect(await evaluateCoupon("", 1000)).toMatchObject({ valid: false, message: "Enter a coupon code" });
    expect(await evaluateCoupon(undefined, 1000)).toMatchObject({ valid: false });
  });

  test("unknown code", async () => {
    expect(await evaluateCoupon("NOPE", 1000)).toMatchObject({ valid: false, message: "Invalid coupon code" });
  });

  test("inactive coupon", async () => {
    addCoupon({ isActive: false });
    const r = await evaluateCoupon("SAVE10", 1000);
    expect(r.valid).toBe(false);
    expect(r.message).toMatch(/no longer active/i);
  });

  test("expired coupon", async () => {
    addCoupon({ expiresAt: past() });
    const r = await evaluateCoupon("SAVE10", 1000);
    expect(r.valid).toBe(false);
    expect(r.message).toMatch(/expired/i);
  });

  test("coupon that expires in the future is accepted", async () => {
    addCoupon({ expiresAt: future() });
    expect((await evaluateCoupon("SAVE10", 1000)).valid).toBe(true);
  });

  test("usage limit reached (timesUsed === usageLimit)", async () => {
    addCoupon({ usageLimit: 5, timesUsed: 5 });
    const r = await evaluateCoupon("SAVE10", 1000);
    expect(r.valid).toBe(false);
    expect(r.message).toMatch(/usage limit/i);
  });

  test("one use left is still valid", async () => {
    addCoupon({ usageLimit: 5, timesUsed: 4 });
    expect((await evaluateCoupon("SAVE10", 1000)).valid).toBe(true);
  });

  test("below the minimum order value", async () => {
    addCoupon({ minOrderValue: 1999 });
    const r = await evaluateCoupon("SAVE10", 1500);
    expect(r.valid).toBe(false);
    expect(r.message).toMatch(/minimum order of ₹1,999/);
  });

  test("exactly the minimum order value is accepted", async () => {
    addCoupon({ minOrderValue: 1999 });
    expect((await evaluateCoupon("SAVE10", 1999)).valid).toBe(true);
  });
});

describe("evaluateCoupon — discount maths", () => {
  test("percentage discount", async () => {
    addCoupon({ type: "PERCENT", value: 10 });
    const r = await evaluateCoupon("SAVE10", 2000);
    expect(r).toMatchObject({ valid: true, discount: 200, message: "10% off applied" });
  });

  test("percentage discount is capped by maxDiscount", async () => {
    addCoupon({ type: "PERCENT", value: 50, maxDiscount: 300 });
    expect((await evaluateCoupon("SAVE10", 2000)).discount).toBe(300);
  });

  test("maxDiscount above the computed discount doesn't inflate it", async () => {
    addCoupon({ type: "PERCENT", value: 10, maxDiscount: 5000 });
    expect((await evaluateCoupon("SAVE10", 2000)).discount).toBe(200);
  });

  test("flat discount", async () => {
    addCoupon({ type: "FLAT", value: 250 });
    expect(await evaluateCoupon("SAVE10", 2000)).toMatchObject({ valid: true, discount: 250, message: "₹250 off applied" });
  });

  test("flat discount can never exceed the subtotal (order can't go negative)", async () => {
    addCoupon({ type: "FLAT", value: 5000 });
    expect((await evaluateCoupon("SAVE10", 800)).discount).toBe(800);
  });

  test("100% coupon is limited to the subtotal", async () => {
    addCoupon({ type: "PERCENT", value: 100 });
    expect((await evaluateCoupon("SAVE10", 999)).discount).toBe(999);
  });

  test("discount is rounded to 2 decimals", async () => {
    addCoupon({ type: "PERCENT", value: 12.5 });
    // 12.5% of 333.33 = 41.66625 -> 41.67
    expect((await evaluateCoupon("SAVE10", 333.33)).discount).toBe(41.67);
  });

  test("Decimal-style string values from Prisma are handled", async () => {
    addCoupon({ type: "PERCENT", value: "15.00", maxDiscount: "100.00", minOrderValue: "500.00" });
    expect((await evaluateCoupon("SAVE10", 1000)).discount).toBe(100);
  });
});

describe("evaluateCoupon — code matching", () => {
  test("case-insensitive and whitespace-tolerant", async () => {
    addCoupon();
    expect((await evaluateCoupon("  save10 ", 1000)).valid).toBe(true);
    expect((await evaluateCoupon("Save10", 1000)).valid).toBe(true);
  });

  test("looks the coupon up by the UPPERCASED, trimmed code", async () => {
    addCoupon();
    await evaluateCoupon("  save10 ", 1000);
    expect(db.coupon.findUnique).toHaveBeenCalledWith({ where: { code: "SAVE10" } });
  });
});

describe("POST /api/coupons/validate", () => {
  const post = (body, secret = "test-secret") =>
    request(app).post("/api/coupons/validate").set("x-internal-secret", secret).send(body);

  test("rejects requests without the internal secret", async () => {
    const res = await request(app).post("/api/coupons/validate").send({ code: "SAVE10", subtotal: 1000 });
    expect(res.status).toBe(401);
    const wrong = await post({ code: "SAVE10", subtotal: 1000 }, "wrong");
    expect(wrong.status).toBe(401);
  });

  test("missing subtotal -> 400", async () => {
    addCoupon();
    expect((await post({ code: "SAVE10" })).status).toBe(400);
  });

  test("valid coupon -> 200 with the discount", async () => {
    addCoupon();
    const res = await post({ code: "save10", subtotal: 2000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ valid: true, code: "SAVE10", type: "PERCENT", value: 10, discount: 200 });
  });

  test("invalid coupon -> 400 with a customer-facing message", async () => {
    const res = await post({ code: "NOPE", subtotal: 2000 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ valid: false, message: "Invalid coupon code" });
  });

  test("previewing a coupon never consumes a use", async () => {
    const c = addCoupon({ usageLimit: 1 });
    await post({ code: "SAVE10", subtotal: 2000 });
    await post({ code: "SAVE10", subtotal: 2000 });
    expect(c.timesUsed).toBe(0);
  });
});

describe("GET /api/coupons/available", () => {
  const get = (subtotal, secret = "test-secret") =>
    request(app).get(`/api/coupons/available${subtotal === undefined ? "" : `?subtotal=${subtotal}`}`).set("x-internal-secret", secret);

  test("needs the internal secret and a sensible subtotal", async () => {
    expect((await get(1000, "wrong")).status).toBe(401);
    expect((await get()).status).toBe(400);
    expect((await get("abc")).status).toBe(400);
    expect((await get(-5)).status).toBe(400);
  });

  test("usable coupons come first by saving, then locked ones by how close they are", async () => {
    addCoupon({ code: "SMALL", type: "FLAT", value: 50 });
    addCoupon({ code: "FAR", minOrderValue: 9000 });
    addCoupon({ code: "BIG", value: 30, maxDiscount: 200 });
    addCoupon({ code: "NEAR", minOrderValue: "1500.50" });
    const { body } = await get(1000);
    expect(body.map((o) => [o.code, o.eligible, o.discount, o.amountNeeded])).toEqual([
      ["BIG", true, 200, 0],
      ["SMALL", true, 50, 0],
      ["NEAR", false, 0, 500.5],
      ["FAR", false, 0, 8000],
    ]);
  });

  test("a coupon unlocks at exactly its minimum order", async () => {
    addCoupon({ minOrderValue: 1999 });
    expect((await get(1998.99)).body[0]).toMatchObject({ eligible: false, amountNeeded: 0.01 });
    expect((await get(1999)).body[0]).toMatchObject({ eligible: true, amountNeeded: 0 });
  });

  test("leaves out switched-off, expired and used-up coupons", async () => {
    addCoupon({ code: "OFF", isActive: false });
    addCoupon({ code: "OLD", expiresAt: past() });
    addCoupon({ code: "GONE", usageLimit: 3, timesUsed: 3 });
    addCoupon({ code: "OK", usageLimit: 3, timesUsed: 2, expiresAt: future() });
    expect((await get(1000)).body.map((o) => o.code)).toEqual(["OK"]);
  });

  test("follows what the admin adds and deletes", async () => {
    expect((await get(1000)).body).toEqual([]);
    addCoupon({ code: "NEW30" });
    expect((await get(1000)).body.map((o) => o.code)).toEqual(["NEW30"]);
    db.__state.coupons.length = 0;
    expect((await get(1000)).body).toEqual([]);
  });

  test("shows the same discount that applying the code gives", async () => {
    addCoupon({ value: 12.5, maxDiscount: 400 });
    for (const subtotal of [333.33, 1000, 50000]) {
      const [offer] = (await get(subtotal)).body;
      const applied = await evaluateCoupon("SAVE10", subtotal);
      expect(offer).toMatchObject({ discount: applied.discount, message: applied.message });
    }
  });

  test("doesn't reveal usage counts", async () => {
    addCoupon({ usageLimit: 100, timesUsed: 7 });
    const [offer] = (await get(1000)).body;
    expect(offer).not.toHaveProperty("timesUsed");
    expect(offer).not.toHaveProperty("usageLimit");
  });
});
