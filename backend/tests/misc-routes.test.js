// Tests for: POST /api/newsletter, paged GET /api/products, and
// GET /api/reviews/featured.

const request = require("supertest");
const express = require("express");

jest.mock("../src/lib/prisma", () => {
  const state = { subscribers: [], products: [], reviews: [] };
  return {
    prisma: {
      __state: state,
      newsletterSubscriber: {
        upsert: jest.fn(async ({ where, create }) => {
          if (!state.subscribers.find((s) => s.email === where.email)) state.subscribers.push({ ...create });
        }),
      },
      product: {
        count: jest.fn(async () => state.products.length),
        findMany: jest.fn(async ({ skip, take }) =>
          state.products.slice(skip ?? 0, take === undefined ? undefined : (skip ?? 0) + take)
        ),
      },
      review: {
        findMany: jest.fn(async () => state.reviews),
        groupBy: jest.fn(async () => []),
      },
    },
  };
});

let app, db;
const SECRET = "test-secret";

beforeEach(() => {
  jest.resetModules();
  process.env.INTERNAL_API_SECRET = SECRET;
  db = require("../src/lib/prisma").prisma;
  app = express();
  app.use(express.json());
  app.use("/api/newsletter", require("../src/routes/newsletter"));
  app.use("/api/products", require("../src/routes/products"));
  app.use("/api/reviews", require("../src/routes/reviews"));
});

const withSecret = (req) => req.set("x-internal-secret", SECRET);

describe("POST /api/newsletter", () => {
  const subscribe = (email) => withSecret(request(app).post("/api/newsletter")).send({ email });

  test("requires the internal secret", async () => {
    expect((await request(app).post("/api/newsletter").send({ email: "a@x.com" })).status).toBe(401);
  });

  test("stores a valid address, lowercased and trimmed", async () => {
    const res = await subscribe("  Buyer@Example.COM ");
    expect(res.status).toBe(201);
    expect(db.__state.subscribers).toEqual([{ email: "buyer@example.com" }]);
  });

  test("subscribing twice is harmless and answers identically (can't probe who's subscribed)", async () => {
    const first = await subscribe("a@x.com");
    const second = await subscribe("a@x.com");
    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
    expect(db.__state.subscribers).toHaveLength(1);
  });

  test.each(["", "   ", "not-an-email", "a@b", "a b@c.com", "@x.com", null, undefined, 42])(
    "rejects %p",
    async (bad) => {
      const res = await subscribe(bad);
      expect(res.status).toBe(400);
      expect(db.__state.subscribers).toHaveLength(0);
    }
  );

  test("rejects absurdly long addresses", async () => {
    expect((await subscribe(`${"a".repeat(260)}@x.com`)).status).toBe(400);
  });
});

describe("GET /api/products — paged mode", () => {
  beforeEach(() => {
    for (let i = 1; i <= 30; i++) db.__state.products.push({ id: `p${i}`, name: `P${i}` });
  });

  test("without `page`, still returns a plain array (existing callers unaffected)", async () => {
    const res = await request(app).get("/api/products");
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(30);
  });

  test("page=1 returns the first 12 with totals", async () => {
    const { body } = await request(app).get("/api/products?page=1");
    expect(body.items).toHaveLength(12);
    expect(body.items[0].id).toBe("p1");
    expect(body).toMatchObject({ total: 30, page: 1, pageSize: 12, totalPages: 3 });
  });

  test("last page has the remainder", async () => {
    const { body } = await request(app).get("/api/products?page=3");
    expect(body.items.map((p) => p.id)).toEqual(["p25", "p26", "p27", "p28", "p29", "p30"]);
  });

  test("custom pageSize, clamped to 1..48", async () => {
    expect((await request(app).get("/api/products?page=1&pageSize=5")).body.items).toHaveLength(5);
    expect((await request(app).get("/api/products?page=1&pageSize=9999")).body.pageSize).toBe(48);
    expect((await request(app).get("/api/products?page=1&pageSize=0")).body.pageSize).toBe(12);
  });

  test("garbage page numbers fall back to page 1", async () => {
    for (const bad of ["0", "-3", "abc", "NaN"]) {
      const { body } = await request(app).get(`/api/products?page=${bad}`);
      expect(body.page).toBe(1);
    }
  });

  test("a page past the end is an empty list, not an error", async () => {
    const res = await request(app).get("/api/products?page=99");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBe(30);
  });

  test("an empty catalogue reports 1 total page", async () => {
    db.__state.products.length = 0;
    const { body } = await request(app).get("/api/products?page=1");
    expect(body).toMatchObject({ items: [], total: 0, totalPages: 1 });
  });
});

describe("GET /api/reviews/featured", () => {
  const rev = (id, o = {}) => ({
    id,
    rating: 5,
    comment: "Excellent quality, fitted perfectly on our vessel.",
    isVerifiedPurchase: true,
    createdAt: new Date(),
    user: { name: "Ravi Kumar Sharma", email: "ravi@private.com" },
    product: { name: "Bush", slug: "bush", isPublished: true, category: { slug: "bronze" } },
    ...o,
  });
  const featured = () => withSecret(request(app).get("/api/reviews/featured"));

  test("returns only the author's FIRST name and never an email", async () => {
    db.__state.reviews.push(rev("r1"));
    const { body } = await featured();
    expect(body).toHaveLength(1);
    expect(body[0].firstName).toBe("Ravi");
    expect(JSON.stringify(body)).not.toContain("ravi@private.com");
    expect(JSON.stringify(body)).not.toContain("Sharma");
    expect(body[0].product).toEqual({ name: "Bush", slug: "bush", categorySlug: "bronze" });
  });

  test("skips too-short comments and unpublished products", async () => {
    db.__state.reviews.push(
      rev("short", { comment: "Good" }),
      rev("hidden", { product: { name: "X", slug: "x", isPublished: false, category: { slug: "c" } } }),
      rev("ok")
    );
    const { body } = await featured();
    expect(body.map((r) => r.id)).toEqual(["ok"]);
  });

  test("returns at most 6", async () => {
    for (let i = 0; i < 10; i++) db.__state.reviews.push(rev(`r${i}`));
    expect((await featured()).body).toHaveLength(6);
  });

  test("no reviews -> empty list", async () => {
    expect((await featured()).body).toEqual([]);
  });

  test("a database failure degrades to an empty list rather than an error", async () => {
    db.review.findMany.mockRejectedValueOnce(new Error("db down"));
    const res = await featured();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("a missing user name falls back to 'Customer'", async () => {
    db.__state.reviews.push(rev("r1", { user: { name: null } }));
    expect((await featured()).body[0].firstName).toBe("Customer");
  });
});
