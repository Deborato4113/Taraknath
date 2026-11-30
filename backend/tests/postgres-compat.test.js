// Behaviour that MySQL gave for free and Postgres does not: case-insensitive
// email matching and product search, plus a stable product order.
// Same approach as the other suites: real routers, in-memory fakes, no database.

const request = require("supertest");
const express = require("express");
const bcrypt = require("bcryptjs");

jest.mock("../src/lib/prisma", () => {
  const users = [];
  return {
    prisma: {
      __state: { users },
      user: {
        findUnique: jest.fn(async ({ where }) => users.find((u) => u.email === where.email) || null),
        create: jest.fn(async ({ data }) => {
          const u = { id: `u${users.length + 1}`, role: "CUSTOMER", ...data };
          users.push(u);
          return u;
        }),
      },
      product: {
        count: jest.fn(async () => 0),
        findMany: jest.fn(async () => []),
      },
      review: { groupBy: jest.fn(async () => []) },
    },
  };
});
jest.mock("../src/lib/email", () => ({ sendPasswordResetEmail: jest.fn(async () => {}) }));
jest.mock("../src/lib/firebaseAdmin", () => ({ apps: [], auth: jest.fn() }));

let app, db;
beforeEach(() => {
  jest.resetModules();
  db = require("../src/lib/prisma").prisma;
  app = express();
  app.use(express.json());
  app.use("/api/auth", require("../src/routes/auth"));
  app.use("/api/products", require("../src/routes/products"));
});

describe("emails are case-insensitive", () => {
  it("registers with the email lowercased and trimmed", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "A", email: "  Akash@Gmail.COM ", password: "password123" });
    expect(res.status).toBe(201);
    expect(db.__state.users[0].email).toBe("akash@gmail.com");
  });

  it("rejects a duplicate that differs only by case", async () => {
    db.__state.users.push({ id: "u0", email: "akash@gmail.com", password: "x" });
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "A", email: "AKASH@gmail.com", password: "password123" });
    expect(res.status).toBe(409);
  });

  it("logs in with any casing of the stored lowercase email", async () => {
    const hash = await bcrypt.hash("password123", 4);
    db.__state.users.push({ id: "u0", email: "akash@gmail.com", password: hash, name: "A" });
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "Akash@Gmail.com", password: "password123" });
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("akash@gmail.com");
  });
});

describe("product search and ordering", () => {
  it("searches name, description and sku case-insensitively", async () => {
    await request(app).get("/api/products?q=locker");
    const { where } = db.product.findMany.mock.calls[0][0];
    expect(where.OR).toEqual([
      { name: { contains: "locker", mode: "insensitive" } },
      { description: { contains: "locker", mode: "insensitive" } },
      { sku: { contains: "locker", mode: "insensitive" } },
    ]);
  });

  it("keeps NULL prices where MySQL put them and breaks ties by id", async () => {
    await request(app).get("/api/products?sort=price_asc");
    await request(app).get("/api/products?sort=price_desc");
    await request(app).get("/api/products");
    const [asc, desc, def] = db.product.findMany.mock.calls.map((c) => c[0].orderBy);
    expect(asc).toEqual([{ price: { sort: "asc", nulls: "first" } }, { id: "asc" }]);
    expect(desc).toEqual([{ price: { sort: "desc", nulls: "last" } }, { id: "asc" }]);
    expect(def).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
  });
});
