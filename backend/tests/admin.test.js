// Tests for the admin additions in backend/src/routes/admin.js:
// dashboard stats (sales chart, top products, low stock), the orders CSV
// export, review moderation and the newsletter list.
// Real route code against in-memory fakes — no live MySQL.

const request = require("supertest");
const express = require("express");

jest.mock("../src/lib/prisma", () => {
  const state = { orders: [], orderItems: [], products: [], reviews: [], subscribers: [], productCount: 0 };
  const inStatuses = (o, where) => !where?.status || (where.status.in ? where.status.in.includes(o.status) : o.status === where.status);
  const inRange = (o, where) => {
    const c = where?.createdAt;
    if (!c) return true;
    const t = new Date(o.createdAt).getTime();
    return (!c.gte || t >= c.gte.getTime()) && (!c.lte || t <= c.lte.getTime());
  };
  return {
    prisma: {
      __state: state,
      product: {
        count: jest.fn(async () => state.productCount),
        findMany: jest.fn(async ({ where }) =>
          state.products
            .filter((p) => p.isBuyable === where.isBuyable && p.isPublished === where.isPublished && p.stock <= where.stock.lte)
            .sort((a, b) => a.stock - b.stock)
        ),
      },
      order: {
        count: jest.fn(async ({ where } = {}) => state.orders.filter((o) => inStatuses(o, where)).length),
        findMany: jest.fn(async ({ where } = {}) => state.orders.filter((o) => inStatuses(o, where) && inRange(o, where))),
      },
      orderItem: {
        findMany: jest.fn(async ({ where }) => {
          const ids = new Set(
            state.orders.filter((o) => inStatuses(o, where.order) && inRange(o, where.order)).map((o) => o.id)
          );
          return state.orderItems.filter((i) => ids.has(i.orderId));
        }),
      },
      review: {
        findMany: jest.fn(async ({ where }) => state.reviews.filter((r) => !where?.rating || r.rating === where.rating)),
        delete: jest.fn(async ({ where }) => {
          const i = state.reviews.findIndex((r) => r.id === where.id);
          if (i < 0) throw Object.assign(new Error("nf"), { code: "P2025" });
          state.reviews.splice(i, 1);
        }),
      },
      coupon: {
        create: jest.fn(async ({ data }) => ({ id: "c1", ...data })),
        update: jest.fn(async ({ data }) => ({ id: "c1", ...data })),
      },
      newsletterSubscriber: { findMany: jest.fn(async () => state.subscribers) },
    },
  };
});

jest.mock("../src/lib/email", () => ({ sendOrderStatusEmail: jest.fn(async () => {}), LOW_STOCK_THRESHOLD: 5 }));

let app, db;
const SECRET = "test-secret";
const get = (path) => request(app).get(`/api/admin${path}`).set("x-internal-secret", SECRET);
const del = (path) => request(app).delete(`/api/admin${path}`).set("x-internal-secret", SECRET);

const DAY = 86400000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const istKey = (d) => new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);

function order(id, { status = "PROCESSING", total = 1000, createdAt = new Date(), ...rest } = {}) {
  const o = {
    id,
    status,
    total,
    subtotal: total,
    discount: 0,
    createdAt,
    user: { name: "Buyer", email: "buyer@example.com", phone: null },
    address: { city: "Kolkata", state: "West Bengal", pincode: "700055", phone: "9999999999" },
    coupon: null,
    payment: { razorpayPaymentId: "pay_1" },
    items: [{ quantity: 1, product: { name: "Bush", sku: "B-1" } }],
    gstin: null,
    billingName: null,
    ...rest,
  };
  db.__state.orders.push(o);
  return o;
}

beforeEach(() => {
  jest.resetModules();
  process.env.INTERNAL_API_SECRET = SECRET;
  db = require("../src/lib/prisma").prisma;
  const router = require("../src/routes/admin");
  app = express();
  app.use(express.json());
  app.use("/api/admin", router);
});

describe("admin auth", () => {
  test("every admin route needs the internal secret", async () => {
    for (const path of ["/stats", "/orders/export.csv", "/reviews", "/newsletter"]) {
      expect((await request(app).get(`/api/admin${path}`)).status).toBe(401);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("GET /api/admin/stats", () => {
  test("keeps the original headline counters", async () => {
    db.__state.productCount = 7;
    order("o1", { status: "PROCESSING", total: 500 });
    order("o2", { status: "DELIVERED", total: 700 });
    order("o3", { status: "PENDING", total: 9999 }); // unpaid — not revenue
    order("o4", { status: "CANCELLED", total: 9999 }); // cancelled — not revenue

    const { body } = await get("/stats");
    expect(body).toMatchObject({ productCount: 7, orderCount: 4, pendingOrders: 1, revenue: 1200 });
  });

  test("salesByDay has exactly 30 consecutive days, oldest first, zero-filled", async () => {
    const { body } = await get("/stats");
    expect(body.salesByDay).toHaveLength(30);
    expect(body.salesWindowDays).toBe(30);
    expect(body.salesByDay.every((d) => d.revenue === 0 && d.orders === 0)).toBe(true);
    expect(body.salesByDay.at(-1).date).toBe(istKey(new Date()));
    for (let i = 1; i < 30; i++) {
      const gap = Date.parse(body.salesByDay[i].date) - Date.parse(body.salesByDay[i - 1].date);
      expect(gap).toBe(DAY);
    }
  });

  test("paid orders land in the right day bucket; unpaid and older ones don't", async () => {
    order("today", { total: 500, createdAt: new Date() });
    order("today2", { total: 250.5, createdAt: new Date() });
    order("past", { total: 300, createdAt: daysAgo(3) });
    order("ancient", { total: 9999, createdAt: daysAgo(45) }); // outside the window
    order("unpaid", { status: "PENDING", total: 9999, createdAt: new Date() });

    const { body } = await get("/stats");
    const bucket = (key) => body.salesByDay.find((d) => d.date === key);

    expect(bucket(istKey(new Date()))).toMatchObject({ revenue: 750.5, orders: 2 });
    expect(bucket(istKey(daysAgo(3)))).toMatchObject({ revenue: 300, orders: 1 });
    expect(body.salesByDay.reduce((a, d) => a + d.revenue, 0)).toBe(1050.5);
  });

  test("an order just after midnight IST counts toward that IST day", async () => {
    // 20:00 UTC on the 14th is 01:30 IST on the 15th
    const utcLate = new Date(Date.now() - 2 * DAY);
    utcLate.setUTCHours(20, 0, 0, 0);
    order("late", { total: 100, createdAt: utcLate });

    const { body } = await get("/stats");
    const expectedKey = istKey(utcLate);
    expect(expectedKey).not.toBe(utcLate.toISOString().slice(0, 10)); // proves the shift matters
    expect(body.salesByDay.find((d) => d.date === expectedKey).revenue).toBe(100);
  });

  test("topProducts ranks by units sold (then revenue), max 5, unpaid ignored", async () => {
    order("o1");
    order("o2");
    order("o3", { status: "PENDING" });
    const mk = (id, name) => ({ id, name, slug: id, sku: id.toUpperCase() });
    const item = (orderId, product, quantity, price) => ({ orderId, product, quantity, price });
    db.__state.orderItems.push(
      item("o1", mk("a", "Bearing"), 5, 100),
      item("o2", mk("a", "Bearing"), 3, 100), // Bearing: 8 units, 800
      item("o1", mk("b", "Bush"), 8, 50), //     Bush: 8 units, 400 -> loses the tie on revenue
      item("o2", mk("c", "Seal"), 1, 2000), //   Seal: 1 unit
      item("o3", mk("d", "Ghost"), 99, 1), //    unpaid — must not appear
      item("o1", mk("e", "E"), 2, 1),
      item("o1", mk("f", "F"), 2, 1),
      item("o1", mk("g", "G"), 2, 1)
    );

    const { body } = await get("/stats");
    expect(body.topProducts).toHaveLength(5);
    expect(body.topProducts.map((p) => p.name).slice(0, 2)).toEqual(["Bearing", "Bush"]);
    expect(body.topProducts[0]).toMatchObject({ units: 8, revenue: 800 });
    expect(body.topProducts.find((p) => p.name === "Ghost")).toBeUndefined();
  });

  test("lowStock lists buyable products at or under the threshold, lowest first", async () => {
    db.__state.products.push(
      { id: "1", name: "Plenty", sku: "P", stock: 50, isBuyable: true, isPublished: true },
      { id: "2", name: "Few", sku: "F", stock: 3, isBuyable: true, isPublished: true },
      { id: "3", name: "None", sku: "N", stock: 0, isBuyable: true, isPublished: true },
      { id: "4", name: "Edge", sku: "E", stock: 5, isBuyable: true, isPublished: true },
      { id: "5", name: "QuoteOnly", sku: "Q", stock: 0, isBuyable: false, isPublished: true }
    );
    const { body } = await get("/stats");
    expect(body.lowStockThreshold).toBe(5);
    expect(body.lowStock.map((p) => p.name)).toEqual(["None", "Few", "Edge"]);
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("GET /api/admin/orders/export.csv", () => {
  const text = (res) => res.text.replace(/^﻿/, "");

  test("returns a CSV download with a UTF-8 BOM and one row per order", async () => {
    order("o1", { total: 1180, gstin: "27AAPFU0939F1ZV", billingName: "Acme Ltd", coupon: { code: "SAVE10" } });
    order("o2", { total: 500 });

    const res = await get("/orders/export.csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="orders-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(res.text.charCodeAt(0)).toBe(0xfeff);

    const lines = text(res).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("Order ID");
    expect(lines[0]).toContain("GSTIN");
    expect(lines[1]).toContain("o1");
    expect(lines[1]).toContain("27AAPFU0939F1ZV");
    expect(lines[1]).toContain("Acme Ltd");
    expect(lines[1]).toContain("SAVE10");
    expect(lines[1]).toContain("1180.00");
    expect(lines[1]).toContain("Bush x1");
  });

  test("commas, quotes and newlines in data are escaped, not allowed to break columns", async () => {
    order("o1", { user: { name: 'Smith, "Bob"\nJr', email: "b@x.com", phone: null } });
    const body = text(await get("/orders/export.csv"));
    expect(body).toContain('"Smith, ""Bob""\nJr"');
  });

  test("formula injection is neutralised (=, +, -, @ get a leading quote)", async () => {
    order("o1", { user: { name: '=HYPERLINK("http://evil","x")', email: "+cmd@x.com", phone: null }, billingName: "@SUM(1)" });
    const body = text(await get("/orders/export.csv"));
    expect(body).toContain(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(body).toContain("'+cmd@x.com");
    expect(body).toContain("'@SUM(1)");
    expect(body).not.toMatch(/(^|,)=HYPERLINK/m);
  });

  test("status filter", async () => {
    order("shipped1", { status: "SHIPPED" });
    order("proc1", { status: "PROCESSING" });
    const body = text(await get("/orders/export.csv?status=SHIPPED"));
    expect(body).toContain("shipped1");
    expect(body).not.toContain("proc1");
  });

  test("date range filter (from/to inclusive)", async () => {
    order("recent", { createdAt: daysAgo(1) });
    order("old", { createdAt: daysAgo(20) });
    const from = istKey(daysAgo(3));
    const body = text(await get(`/orders/export.csv?from=${from}`));
    expect(body).toContain("recent");
    expect(body).not.toContain("old,");
  });

  test("bad status / bad dates -> 400", async () => {
    expect((await get("/orders/export.csv?status=BOGUS")).status).toBe(400);
    expect((await get("/orders/export.csv?from=notadate")).status).toBe(400);
    expect((await get("/orders/export.csv?to=notadate")).status).toBe(400);
  });

  test("no orders -> header row only", async () => {
    const lines = text(await get("/orders/export.csv")).split("\r\n");
    expect(lines).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("review moderation", () => {
  const review = (id, rating) => ({ id, rating, comment: "c", user: { name: "U", email: "u@x.com" }, product: { id: "p", name: "P", slug: "p", category: { slug: "c" } } });

  test("lists reviews; rating filter works", async () => {
    db.__state.reviews.push(review("r1", 1), review("r2", 5), review("r3", 1));
    expect((await get("/reviews")).body).toHaveLength(3);
    const ones = await get("/reviews?rating=1");
    expect(ones.body.map((r) => r.id)).toEqual(["r1", "r3"]);
  });

  test("invalid rating filter -> 400", async () => {
    expect((await get("/reviews?rating=9")).status).toBe(400);
    expect((await get("/reviews?rating=abc")).status).toBe(400);
  });

  test("delete removes the review; unknown id -> 404", async () => {
    db.__state.reviews.push(review("r1", 1));
    expect((await del("/reviews/r1")).status).toBe(200);
    expect(db.__state.reviews).toHaveLength(0);
    expect((await del("/reviews/r1")).status).toBe(404);
  });
});

describe("GET /api/admin/newsletter", () => {
  test("returns subscribers and a count", async () => {
    db.__state.subscribers.push({ id: "1", email: "a@x.com", createdAt: new Date() }, { id: "2", email: "b@x.com", createdAt: new Date() });
    const { body } = await get("/newsletter");
    expect(body.count).toBe(2);
    expect(body.subscribers.map((s) => s.email)).toEqual(["a@x.com", "b@x.com"]);
  });
});

// ─────────────────────────────────────────────────────────────────────
describe("coupon expiry", () => {
  const send = (method, path, body) =>
    request(app)[method](`/api/admin${path}`).set("x-internal-secret", SECRET).send(body);
  const base = { code: "new30", type: "PERCENT", value: "30" };

  test("a plain date lasts until the end of that day in India", async () => {
    const res = await send("post", "/coupons", { ...base, expiresAt: "2026-12-31" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ code: "NEW30", expiresAt: "2026-12-31T18:29:59.999Z" });
    const edited = await send("put", "/coupons/c1", { expiresAt: "2027-01-05" });
    expect(edited.body.expiresAt).toBe("2027-01-05T18:29:59.999Z");
  });

  test("no date means no expiry, and an exact time is kept", async () => {
    expect((await send("post", "/coupons", { ...base, expiresAt: "" })).body.expiresAt).toBeNull();
    const exact = await send("post", "/coupons", { ...base, expiresAt: "2026-12-31T10:00:00.000Z" });
    expect(exact.body.expiresAt).toBe("2026-12-31T10:00:00.000Z");
  });
});
