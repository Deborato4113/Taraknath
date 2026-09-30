// Tests for the RFQ ("Request a Quote") API — backend/src/routes/quotes.js
//
// Runs the REAL route module (no source code duplicated here) inside an
// isolated Express app, with the database and email layers mocked out via
// jest.mock so this suite needs no live MySQL connection and never calls
// the real Resend API. Run with: npm test (from the backend folder).

const request = require("supertest");
const express = require("express");

// In-memory fake standing in for backend/src/lib/prisma.js — shaped only
// to satisfy what quotes.js actually calls. Jest hoists jest.mock() calls
// above regular requires and forbids the factory from closing over
// outer-scope variables, so all state lives INSIDE the factory itself;
// __store/__reset are exposed on the mock so the tests below can inspect
// and reset it.
jest.mock("../src/lib/prisma", () => {
  const PRODUCTS = {
    "prod-1": { name: "Anchor Capstan", sku: "SKU-001" },
    "prod-2": { name: "Bronze Bush", sku: "SKU-002" },
  };
  let store = [];
  let idCounter = 1;

  return {
    prisma: {
      quoteRequest: {
        create: jest.fn(async ({ data }) => {
          const id = `qr-${idCounter++}`;
          const items = data.items.create.map((i, idx) => ({
            id: `qri-${id}-${idx}`,
            productId: i.productId,
            quantity: i.quantity,
            note: i.note,
            product: PRODUCTS[i.productId] || { name: "Unknown Product", sku: "N/A" },
          }));
          const record = {
            id,
            userId: data.userId,
            projectRef: data.projectRef,
            message: data.message,
            items,
            user: { id: data.userId, name: "Test User", email: "test.user@example.com" },
            createdAt: new Date().toISOString(),
          };
          store.push(record);
          return record;
        }),
        findMany: jest.fn(async ({ where }) => store.filter((r) => r.userId === where.userId)),
      },
      __reset() {
        store = [];
        idCounter = 1;
      },
    },
  };
});

jest.mock("../src/lib/email", () => ({
  sendQuoteRequestEmail: jest.fn(async () => ({ id: "mock-email-id" })),
}));

const { prisma } = require("../src/lib/prisma");
const { sendQuoteRequestEmail } = require("../src/lib/email");
const quotesRouter = require("../src/routes/quotes");

const SECRET = "test-secret";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/quotes", quotesRouter);
  return app;
}

let app;

beforeEach(() => {
  process.env.INTERNAL_API_SECRET = SECRET;
  prisma.__reset();
  sendQuoteRequestEmail.mockClear();
  app = buildApp();
});

const authed = (req) => req.set("x-internal-secret", SECRET);

describe("auth gate", () => {
  test("POST with no secret header -> 401", async () => {
    const res = await request(app).post("/api/quotes").send({ userId: "u1", items: [{ productId: "prod-1", quantity: 1 }] });
    expect(res.status).toBe(401);
  });

  test("POST with wrong secret -> 401", async () => {
    const res = await request(app)
      .post("/api/quotes")
      .set("x-internal-secret", "wrong")
      .send({ userId: "u1", items: [{ productId: "prod-1", quantity: 1 }] });
    expect(res.status).toBe(401);
  });

  test("GET with no secret header -> 401", async () => {
    const res = await request(app).get("/api/quotes?userId=u1");
    expect(res.status).toBe(401);
  });
});

describe("POST /api/quotes — validation", () => {
  test("missing userId -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ items: [{ productId: "prod-1", quantity: 1 }] });
    expect(res.status).toBe(400);
  });

  test("missing items -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1" });
    expect(res.status).toBe(400);
  });

  test("empty items array -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [] });
    expect(res.status).toBe(400);
  });

  test("items not an array -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: "nope" });
    expect(res.status).toBe(400);
  });

  test("item missing productId -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ quantity: 2 }] });
    expect(res.status).toBe(400);
  });

  test("item missing quantity -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1" }] });
    expect(res.status).toBe(400);
  });

  test("item quantity = 0 -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: 0 }] });
    expect(res.status).toBe(400);
  });

  test("item quantity negative -> 400", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: -5 }] });
    expect(res.status).toBe(400);
  });

  test("one bad item among several -> 400 (rejects the whole request)", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({
      userId: "u1",
      items: [
        { productId: "prod-1", quantity: 2 },
        { productId: "prod-2", quantity: 0 },
      ],
    });
    expect(res.status).toBe(400);
  });

  // Regression tests for the bug this suite caught: the original check
  // (`!i.quantity || i.quantity < 1`) let non-numeric strings through,
  // because "abc" < 1 evaluates to false (NaN comparison). Fixed with
  // Number.isInteger(Number(quantity)).
  test("non-numeric quantity string ('abc') -> 400 [regression]", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: "abc" }] });
    expect(res.status).toBe(400);
  });

  test("fractional quantity (1.5) -> 400 [regression]", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: 1.5 }] });
    expect(res.status).toBe(400);
  });

  test("numeric string quantity ('3') is still accepted", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: "3" }] });
    expect(res.status).toBe(201);
  });
});

describe("POST /api/quotes — happy path", () => {
  test("valid payload creates a quote request and returns it", async () => {
    const res = await authed(request(app).post("/api/quotes")).send({
      userId: "u1",
      projectRef: "PO-2026-001",
      message: "Need these by end of month",
      items: [
        { productId: "prod-1", quantity: 3, note: "Marine grade" },
        { productId: "prod-2", quantity: 10 },
      ],
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe("string");
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0].product.name).toBe("Anchor Capstan");
  });

  test("fires the confirmation email on success", async () => {
    await authed(request(app).post("/api/quotes")).send({
      userId: "u1",
      items: [{ productId: "prod-1", quantity: 1 }],
    });
    expect(sendQuoteRequestEmail).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/quotes", () => {
  test("missing userId -> 400", async () => {
    const res = await authed(request(app).get("/api/quotes"));
    expect(res.status).toBe(400);
  });

  test("returns only the requesting user's quote requests (no cross-user leak)", async () => {
    await authed(request(app).post("/api/quotes")).send({ userId: "u1", items: [{ productId: "prod-1", quantity: 1 }] });
    await authed(request(app).post("/api/quotes")).send({ userId: "u2", items: [{ productId: "prod-2", quantity: 2 }] });

    const resU1 = await authed(request(app).get("/api/quotes?userId=u1"));
    expect(resU1.status).toBe(200);
    expect(resU1.body).toHaveLength(1);
    expect(resU1.body[0].userId).toBe("u1");

    const resU2 = await authed(request(app).get("/api/quotes?userId=u2"));
    expect(resU2.body).toHaveLength(1);
    expect(resU2.body[0].userId).toBe("u2");
  });
});
