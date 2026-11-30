// Tests for the order routes added in this phase (backend/src/routes/orders.js):
//   - GSTIN / billing name captured at order creation
//   - customer cancellation (+ Razorpay refund, stock and coupon handling)
//   - GST invoice PDF
//   - rate limiting on guest order tracking
// Real route code against in-memory fakes for the database and Razorpay.

const request = require("supertest");
const express = require("express");

jest.mock("../src/lib/prisma", () => {
  const state = { orders: [], products: [], coupons: [], cartItems: [], created: [] };
  const matches = (obj, where = {}) =>
    Object.entries(where).every(([k, v]) => (v && typeof v === "object" && !(v instanceof Date) ? true : obj[k] === v));

  const prisma = {
    __state: state,
    order: {
      findUnique: jest.fn(async ({ where }) => {
        const o = state.orders.find((x) => x.id === where.id);
        return o ? JSON.parse(JSON.stringify(o), (k, v) => (k === "createdAt" ? new Date(v) : v)) : null;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        const hits = state.orders.filter((o) => matches(o, where));
        hits.forEach((o) => Object.assign(o, data));
        return { count: hits.length };
      }),
      create: jest.fn(async ({ data }) => {
        const order = { id: "ord_new", ...data, items: [] };
        state.created.push(order);
        return order;
      }),
    },
    product: {
      update: jest.fn(async ({ where, data }) => {
        const p = state.products.find((x) => x.id === where.id);
        if (data.stock?.increment) p.stock += data.stock.increment;
        return p;
      }),
    },
    coupon: {
      updateMany: jest.fn(async ({ where, data }) => {
        const c = state.coupons.find((x) => x.id === where.id && x.timesUsed > 0);
        if (c && data.timesUsed?.decrement) c.timesUsed -= data.timesUsed.decrement;
        return { count: c ? 1 : 0 };
      }),
      update: jest.fn(async () => ({})),
    },
    cartItem: { findMany: jest.fn(async () => state.cartItems) },
    address: { create: jest.fn(async ({ data }) => ({ id: "addr1", ...data })) },
    payment: { create: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (arg) => (Array.isArray(arg) ? Promise.all(arg) : arg(prisma))),
  };
  return { prisma };
});

jest.mock("../src/lib/email", () => ({
  sendOrderConfirmationEmail: jest.fn(async () => {}),
  sendOrderStatusEmail: jest.fn(async () => {}),
  sendLowStockAlert: jest.fn(async () => {}),
  LOW_STOCK_THRESHOLD: 5,
}));

jest.mock("../src/lib/mqtt", () => ({ publish: jest.fn(), close: jest.fn(), TOPIC_PREFIX: "taraknath" }));

jest.mock("razorpay", () => {
  const instance = {
    orders: { create: jest.fn(async ({ amount }) => ({ id: "rzp_order_1", amount, currency: "INR" })) },
    payments: { refund: jest.fn(async () => ({ id: "rfnd_1" })) },
  };
  const ctor = jest.fn(() => instance);
  ctor.__instance = instance;
  return ctor;
});

// evaluateCoupon is exercised in coupons.test.js — keep this suite focused.
jest.mock("../src/routes/coupons", () => ({ evaluateCoupon: jest.fn(async () => ({ valid: false, message: "nope" })) }));

let app, db, rzp, mail, mq;
const SECRET = "test-secret";

function seedOrder(overrides = {}) {
  const order = {
    id: "ordABCDEFGH12345678",
    userId: "u1",
    status: "PROCESSING",
    subtotal: 1180,
    discount: 0,
    total: 1180,
    couponId: null,
    gstin: null,
    billingName: null,
    createdAt: new Date("2026-10-20T10:00:00Z").toISOString(),
    user: { id: "u1", name: "Buyer", email: "buyer@example.com" },
    address: { line1: "1 Dock Rd", city: "Kolkata", state: "West Bengal", pincode: "700055", country: "India", phone: "9999999999" },
    coupon: null,
    payment: { id: "pay1", razorpayPaymentId: "pay_123", amount: 1180 },
    items: [{ id: "i1", productId: "p1", quantity: 2, price: 590, product: { name: "Bush", sku: "B-1" } }],
    ...overrides,
  };
  db.__state.orders.push(order);
  return order;
}

beforeEach(() => {
  jest.resetModules();
  process.env.INTERNAL_API_SECRET = SECRET;
  process.env.RAZORPAY_KEY_ID = "key";
  process.env.RAZORPAY_KEY_SECRET = "secret";
  db = require("../src/lib/prisma").prisma;
  rzp = require("razorpay").__instance;
  mail = require("../src/lib/email");
  mq = require("../src/lib/mqtt");
  db.__state.products.push({ id: "p1", stock: 10 });
  const router = require("../src/routes/orders");
  app = express();
  app.use(express.json());
  app.use("/api/orders", router);
});

const post = (path, body) => request(app).post(`/api/orders${path}`).set("x-internal-secret", SECRET).send(body);
const get = (path) => request(app).get(`/api/orders${path}`).set("x-internal-secret", SECRET);

// ─────────────────────────────────────────────────────────────────────
describe("POST /api/orders/:id/cancel", () => {
  test("requires the internal secret", async () => {
    seedOrder();
    const res = await request(app).post("/api/orders/ordABCDEFGH12345678/cancel").send({ userId: "u1" });
    expect(res.status).toBe(401);
  });

  test("userId is required", async () => {
    seedOrder();
    expect((await post("/ordABCDEFGH12345678/cancel", {})).status).toBe(400);
  });

  test("unknown order -> 404", async () => {
    expect((await post("/nope/cancel", { userId: "u1" })).status).toBe(404);
  });

  test("someone else's order -> 404 (not 403: don't reveal it exists)", async () => {
    const o = seedOrder();
    const res = await post(`/${o.id}/cancel`, { userId: "attacker" });
    expect(res.status).toBe(404);
    expect(o.status).toBe("PROCESSING");
    expect(rzp.payments.refund).not.toHaveBeenCalled();
  });

  test("PROCESSING (paid) order: refunds the full amount, restocks, cancels, emails", async () => {
    const o = seedOrder({ status: "PROCESSING" });
    const res = await post(`/${o.id}/cancel`, { userId: "u1" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, status: "CANCELLED", refunded: true, refundId: "rfnd_1" });
    expect(o.status).toBe("CANCELLED");

    expect(rzp.payments.refund).toHaveBeenCalledTimes(1);
    const [paymentId, opts] = rzp.payments.refund.mock.calls[0];
    expect(paymentId).toBe("pay_123");
    expect(opts.amount).toBe(118000); // ₹1180 in paise

    expect(db.__state.products[0].stock).toBe(12); // 10 + 2 returned
    expect(mail.sendOrderStatusEmail).toHaveBeenCalledWith(expect.objectContaining({ status: "CANCELLED" }));

    // Announced over MQTT — with ids/status only, never personal details
    expect(mq.publish).toHaveBeenCalledWith("orders/cancelled", {
      orderId: o.id,
      previousStatus: "PROCESSING",
      refunded: true,
    });
  });

  test("PAID order is also refundable", async () => {
    const o = seedOrder({ status: "PAID" });
    expect((await post(`/${o.id}/cancel`, { userId: "u1" })).status).toBe(200);
    expect(rzp.payments.refund).toHaveBeenCalled();
  });

  test("PENDING order: cancelled WITHOUT any refund, coupon redemption released, stock untouched", async () => {
    db.__state.coupons.push({ id: "c1", timesUsed: 3 });
    const o = seedOrder({ status: "PENDING", couponId: "c1", payment: { id: "pay1", razorpayPaymentId: null, amount: 1180 } });

    const res = await post(`/${o.id}/cancel`, { userId: "u1" });

    expect(res.status).toBe(200);
    expect(res.body.refunded).toBe(false);
    expect(o.status).toBe("CANCELLED");
    expect(rzp.payments.refund).not.toHaveBeenCalled();
    expect(db.__state.coupons[0].timesUsed).toBe(2);
    expect(db.__state.products[0].stock).toBe(10);
  });

  test("a paid order's coupon use is NOT given back", async () => {
    db.__state.coupons.push({ id: "c1", timesUsed: 3 });
    const o = seedOrder({ status: "PROCESSING", couponId: "c1" });
    await post(`/${o.id}/cancel`, { userId: "u1" });
    expect(db.__state.coupons[0].timesUsed).toBe(3);
  });

  test("refund failure -> 502, order restored, stock NOT changed", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {}); // expected log from the failure path
    rzp.payments.refund.mockRejectedValueOnce(new Error("gateway down"));
    const o = seedOrder({ status: "PROCESSING" });

    const res = await post(`/${o.id}/cancel`, { userId: "u1" });

    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/NOT cancelled/);
    expect(o.status).toBe("PROCESSING");
    expect(db.__state.products[0].stock).toBe(10);
    expect(mail.sendOrderStatusEmail).not.toHaveBeenCalled();
    expect(mq.publish).not.toHaveBeenCalled(); // nothing was cancelled, so nothing to announce
  });

  test.each(["SHIPPED", "DELIVERED"])("%s order can't be cancelled", async (status) => {
    const o = seedOrder({ status });
    const res = await post(`/${o.id}/cancel`, { userId: "u1" });
    expect(res.status).toBe(400);
    expect(o.status).toBe(status);
    expect(rzp.payments.refund).not.toHaveBeenCalled();
  });

  test("already-cancelled order -> 400, and never refunds twice", async () => {
    const o = seedOrder({ status: "PROCESSING" });
    await post(`/${o.id}/cancel`, { userId: "u1" });
    const again = await post(`/${o.id}/cancel`, { userId: "u1" });
    expect(again.status).toBe(400);
    expect(rzp.payments.refund).toHaveBeenCalledTimes(1);
    expect(db.__state.products[0].stock).toBe(12); // restocked once, not twice
  });

  test("two simultaneous cancels -> only one refund", async () => {
    const o = seedOrder({ status: "PROCESSING" });
    const [a, b] = await Promise.all([
      post(`/${o.id}/cancel`, { userId: "u1" }),
      post(`/${o.id}/cancel`, { userId: "u1" }),
    ]);
    expect([a.status, b.status].sort()).not.toEqual([200, 200]);
    expect(rzp.payments.refund).toHaveBeenCalledTimes(1);
  });

  test("paid order with no payment id on file is refused rather than cancelled unrefunded", async () => {
    const o = seedOrder({ status: "PROCESSING", payment: { id: "pay1", razorpayPaymentId: null, amount: 1180 } });
    const res = await post(`/${o.id}/cancel`, { userId: "u1" });
    expect(res.status).toBe(409);
    expect(o.status).toBe("PROCESSING");
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("GET /api/orders/:id/invoice", () => {
  const SELLER_ENV = { SELLER_GSTIN: "27AAPFU0939F1ZV", SELLER_STATE: "West Bengal" };
  beforeEach(() => Object.assign(process.env, SELLER_ENV));
  afterEach(() => Object.keys(SELLER_ENV).forEach((k) => delete process.env[k]));

  const binary = (res, cb) => {
    const chunks = [];
    res.on("data", (c) => chunks.push(c));
    res.on("end", () => cb(null, Buffer.concat(chunks)));
  };

  test("paid order -> a real PDF download", async () => {
    const o = seedOrder({ status: "PROCESSING", gstin: "27AAPFU0939F1ZV", billingName: "Acme Shipyards Pvt Ltd" });
    const res = await get(`/${o.id}/invoice?userId=u1`).buffer(true).parse(binary);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
    expect(res.headers["content-disposition"]).toContain("INV-");
    expect(res.headers["content-disposition"]).toContain(".pdf");
    expect(res.body.slice(0, 5).toString()).toBe("%PDF-");
    expect(res.body.length).toBeGreaterThan(1000);
  });

  test("works for an inter-state order too (IGST layout)", async () => {
    const o = seedOrder({ address: { line1: "x", city: "Mumbai", state: "Maharashtra", pincode: "400001", country: "India", phone: "1" } });
    const res = await get(`/${o.id}/invoice?userId=u1`).buffer(true).parse(binary);
    expect(res.status).toBe(200);
    expect(res.body.slice(0, 5).toString()).toBe("%PDF-");
  });

  test.each(["PENDING", "CANCELLED"])("%s order has no invoice -> 400", async (status) => {
    const o = seedOrder({ status });
    const res = await get(`/${o.id}/invoice?userId=u1`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/paid/i);
  });

  test("someone else's order -> 404", async () => {
    const o = seedOrder();
    expect((await get(`/${o.id}/invoice?userId=attacker`)).status).toBe(404);
  });

  test("unknown order -> 404", async () => {
    expect((await get("/nope/invoice?userId=u1")).status).toBe(404);
  });

  test("requires the internal secret", async () => {
    const o = seedOrder();
    expect((await request(app).get(`/api/orders/${o.id}/invoice?userId=u1`)).status).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("POST /api/orders — GSTIN at checkout", () => {
  beforeEach(() => {
    db.__state.cartItems.push({ productId: "p1", quantity: 1, product: { id: "p1", name: "Bush", price: 590, stock: 10, isBuyable: true } });
  });
  const address = { line1: "1 Dock Rd", city: "Kolkata", state: "West Bengal", pincode: "700055", phone: "9999999999" };

  test("a malformed GSTIN is rejected before anything is created", async () => {
    const res = await post("", { userId: "u1", address, gstin: "NOT-A-GSTIN" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/GSTIN/);
    expect(db.__state.created).toHaveLength(0);
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  test("a GSTIN with a wrong check character is rejected", async () => {
    const res = await post("", { userId: "u1", address, gstin: "27AAPFU0939F1ZX" });
    expect(res.status).toBe(400);
  });

  test("a valid GSTIN + billing name are saved on the order (normalised)", async () => {
    const res = await post("", { userId: "u1", address, gstin: " 27aapfu0939f1zv ", billingName: "  Acme Shipyards  " });
    expect(res.status).toBe(201);
    expect(db.__state.created[0]).toMatchObject({ gstin: "27AAPFU0939F1ZV", billingName: "Acme Shipyards" });
  });

  test("GSTIN is optional — a normal consumer order stores nulls", async () => {
    const res = await post("", { userId: "u1", address });
    expect(res.status).toBe(201);
    expect(db.__state.created[0]).toMatchObject({ gstin: null, billingName: null });
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("POST /api/orders/track rate limiting", () => {
  // track needs prisma.order.findUnique to miss; our fake returns null for unknown ids.
  const track = (orderId, contact) => post("/track", { orderId, contact });

  test("10 failed lookups on one order ID, then 429", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await track("ordABCDEFGH12345678", `guess${i}@example.com`)).status).toBe(404);
    }
    const blocked = await track("ordABCDEFGH12345678", "another@example.com");
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  test("a correct lookup still works and isn't counted", async () => {
    const o = seedOrder({ status: "PROCESSING" });
    o.user = { email: "buyer@example.com", phone: null };
    for (let i = 0; i < 15; i++) {
      const res = await track(o.id, "buyer@example.com");
      expect(res.status).toBe(200);
    }
  });

  test("failures against one order don't lock another", async () => {
    for (let i = 0; i < 10; i++) await track("order-A", `g${i}@x.com`);
    expect((await track("order-A", "z@x.com")).status).toBe(429);
    expect((await track("order-B", "z@x.com")).status).toBe(404);
  });
});
