// Tests for the failure-counting rate limiter (src/lib/rateLimit.js) and
// its use on password login (src/routes/auth.js).

const request = require("supertest");
const express = require("express");
const bcrypt = require("bcryptjs");
const { createFailureLimiter } = require("../src/lib/rateLimit");

// ── The limiter on its own, with a fake clock ───────────────────────────
function makeApp({ max = 3, windowMs = 1000, clock } = {}) {
  const limiter = createFailureLimiter({
    windowMs,
    max,
    keyFn: (req) => req.body?.who || null,
    now: clock,
  });
  const app = express();
  app.use(express.json());
  // 200 for the right secret, 401 for anything else
  app.post("/x", limiter, (req, res) => (req.body.secret === "right" ? res.json({ ok: true }) : res.status(401).json({ error: "no" })));
  return { app, limiter };
}

describe("createFailureLimiter", () => {
  test("blocks with 429 + Retry-After after `max` failures", async () => {
    let t = 1000;
    const { app } = makeApp({ max: 3, windowMs: 60000, clock: () => t });

    for (let i = 0; i < 3; i++) {
      const r = await request(app).post("/x").send({ who: "a", secret: "wrong" });
      expect(r.status).toBe(401);
    }
    const blocked = await request(app).post("/x").send({ who: "a", secret: "wrong" });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(blocked.body.error).toMatch(/too many/i);
  });

  test("successful requests are not counted", async () => {
    const { app } = makeApp({ max: 2 });
    for (let i = 0; i < 10; i++) {
      const r = await request(app).post("/x").send({ who: "a", secret: "right" });
      expect(r.status).toBe(200);
    }
  });

  test("the limit is per key — one target being hammered doesn't block another", async () => {
    const { app } = makeApp({ max: 2 });
    for (let i = 0; i < 2; i++) await request(app).post("/x").send({ who: "a", secret: "wrong" });
    expect((await request(app).post("/x").send({ who: "a", secret: "wrong" })).status).toBe(429);
    expect((await request(app).post("/x").send({ who: "b", secret: "wrong" })).status).toBe(401);
  });

  test("failures expire once the window has passed", async () => {
    let t = 0;
    const { app } = makeApp({ max: 2, windowMs: 1000, clock: () => t });
    await request(app).post("/x").send({ who: "a", secret: "wrong" });
    await request(app).post("/x").send({ who: "a", secret: "wrong" });
    expect((await request(app).post("/x").send({ who: "a", secret: "wrong" })).status).toBe(429);

    t = 1500; // window over
    expect((await request(app).post("/x").send({ who: "a", secret: "right" })).status).toBe(200);
  });

  test("requests with no key (nothing to limit on) pass straight through", async () => {
    const { app } = makeApp({ max: 1 });
    for (let i = 0; i < 5; i++) {
      expect((await request(app).post("/x").send({ secret: "wrong" })).status).toBe(401);
    }
  });

  test("a throwing keyFn doesn't break the request", async () => {
    const limiter = createFailureLimiter({ keyFn: () => { throw new Error("boom"); } });
    const app = express();
    app.get("/y", limiter, (req, res) => res.json({ ok: true }));
    expect((await request(app).get("/y")).status).toBe(200);
  });

  test("reset() clears all counts", async () => {
    const { app, limiter } = makeApp({ max: 1 });
    await request(app).post("/x").send({ who: "a", secret: "wrong" });
    expect((await request(app).post("/x").send({ who: "a", secret: "wrong" })).status).toBe(429);
    limiter.reset();
    expect((await request(app).post("/x").send({ who: "a", secret: "wrong" })).status).toBe(401);
  });
});

// ── Login brute-force protection, end to end through the real router ────
jest.mock("../src/lib/prisma", () => {
  const users = [];
  return {
    prisma: {
      __state: { users },
      user: { findUnique: jest.fn(async ({ where }) => users.find((u) => u.email === where.email) || null) },
    },
  };
});
jest.mock("../src/lib/email", () => ({ sendPasswordResetEmail: jest.fn(async () => {}) }));
jest.mock("../src/lib/firebaseAdmin", () => ({ apps: [], auth: jest.fn() }));

describe("POST /api/auth/login brute-force protection", () => {
  let app, db;

  beforeEach(async () => {
    jest.resetModules();
    db = require("../src/lib/prisma").prisma;
    const router = require("../src/routes/auth");
    app = express();
    app.use(express.json());
    app.use("/api/auth", router);
    db.__state.users.push({
      id: "u1",
      email: "buyer@example.com",
      name: "Buyer",
      role: "CUSTOMER",
      password: await bcrypt.hash("correct-horse", 4),
    });
  });

  const login = (email, password) => request(app).post("/api/auth/login").send({ email, password });

  test("correct password works and never exposes the hash", async () => {
    const res = await login("buyer@example.com", "correct-horse");
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("buyer@example.com");
    expect(res.body.password).toBeUndefined();
  });

  test("10 wrong passwords, then the 11th attempt is blocked with 429", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await login("buyer@example.com", "wrong")).status).toBe(401);
    }
    const blocked = await login("buyer@example.com", "wrong");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many failed login attempts/i);
  });

  test("once blocked, even the correct password is refused until the window passes", async () => {
    for (let i = 0; i < 10; i++) await login("buyer@example.com", "wrong");
    expect((await login("buyer@example.com", "correct-horse")).status).toBe(429);
  });

  test("the block is per account — other emails can still log in", async () => {
    db.__state.users.push({
      id: "u2", email: "other@example.com", name: "Other", role: "CUSTOMER",
      password: await bcrypt.hash("other-pass", 4),
    });
    for (let i = 0; i < 10; i++) await login("buyer@example.com", "wrong");
    expect((await login("other@example.com", "other-pass")).status).toBe(200);
  });

  test("email matching for the limit is case-insensitive", async () => {
    for (let i = 0; i < 5; i++) await login("buyer@example.com", "wrong");
    for (let i = 0; i < 5; i++) await login("BUYER@Example.com", "wrong");
    expect((await login("buyer@example.com", "wrong")).status).toBe(429);
  });

  test("successful logins don't count toward the limit", async () => {
    for (let i = 0; i < 25; i++) {
      expect((await login("buyer@example.com", "correct-horse")).status).toBe(200);
    }
  });

  test("validation errors (400) and 'no such user' lookups are handled sanely", async () => {
    expect((await request(app).post("/api/auth/login").send({})).status).toBe(400);
    expect((await login("ghost@example.com", "x")).status).toBe(401);
  });
});
