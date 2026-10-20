// Tests for the forgot-password / reset-password flow in
// backend/src/routes/auth.js. Runs the REAL router against in-memory fakes
// for the database and email layer — no live MySQL, no real emails sent.
// Run with: npm test (from the backend folder).

const request = require("supertest");
const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

// All mock state lives INSIDE the factory (Jest forbids factories from
// closing over outer variables). jest.resetModules() in beforeEach re-runs
// the factory, so every test starts with a fresh, empty "database".
jest.mock("../src/lib/prisma", () => {
  const users = [];
  const tokens = [];
  return {
    prisma: {
      __state: { users, tokens },
      user: {
        findUnique: jest.fn(async ({ where }) => users.find((u) => u.email === where.email) || null),
        update: jest.fn(async ({ where, data }) => {
          const u = users.find((x) => x.email === where.email);
          if (!u) throw Object.assign(new Error("not found"), { code: "P2025" });
          Object.assign(u, data);
          return u;
        }),
      },
      verificationToken: {
        create: jest.fn(async ({ data }) => {
          tokens.push({ ...data });
          return data;
        }),
        findUnique: jest.fn(async ({ where }) => tokens.find((t) => t.token === where.token) || null),
        deleteMany: jest.fn(async ({ where }) => {
          for (let i = tokens.length - 1; i >= 0; i--) {
            if (tokens[i].identifier === where.identifier) tokens.splice(i, 1);
          }
        }),
      },
    },
  };
});

jest.mock("../src/lib/email", () => ({
  sendPasswordResetEmail: jest.fn(async () => {}),
}));

// auth.js imports firebase-admin on load; it isn't used by these routes.
jest.mock("../src/lib/firebaseAdmin", () => ({ apps: [], auth: jest.fn() }));

let app, db, mail;

beforeEach(() => {
  jest.resetModules();
  db = require("../src/lib/prisma").prisma;
  mail = require("../src/lib/email");
  const router = require("../src/routes/auth");
  app = express();
  app.use(express.json());
  app.use("/api/auth", router);
  db.__state.users.push({ id: "u1", email: "buyer@example.com", name: "Buyer", password: "old-hash" });
});

// Pulls the raw token back out of the link "emailed" to the user.
function lastEmailedToken() {
  const { resetUrl } = mail.sendPasswordResetEmail.mock.calls.at(-1)[0];
  return new URL(resetUrl).searchParams.get("token");
}

describe("POST /api/auth/forgot-password", () => {
  test("missing email -> 400", async () => {
    const res = await request(app).post("/api/auth/forgot-password").send({});
    expect(res.status).toBe(400);
  });

  test("unknown email -> same 200 message, no email sent, no token stored (no account enumeration)", async () => {
    const known = await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "nobody@example.com" });

    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(mail.sendPasswordResetEmail).toHaveBeenCalledTimes(1); // only the known one
    expect(db.__state.tokens).toHaveLength(1);
  });

  test("known email -> emails a link, stores only a HASH of the token", async () => {
    await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });

    const raw = lastEmailedToken();
    expect(raw).toMatch(/^[0-9a-f]{64}$/);

    const [stored] = db.__state.tokens;
    expect(stored.token).not.toBe(raw);
    expect(stored.token).toBe(crypto.createHash("sha256").update(raw).digest("hex"));
    expect(stored.identifier).toBe("password-reset:buyer@example.com");
  });

  test("email is case/space-insensitive", async () => {
    await request(app).post("/api/auth/forgot-password").send({ email: "  Buyer@Example.COM " });
    expect(mail.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });

  test("requesting a second link voids the first (one live token per account)", async () => {
    await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
    const first = lastEmailedToken();
    await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
    const second = lastEmailedToken();

    expect(db.__state.tokens).toHaveLength(1);

    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token: first, password: "newpassword1" });
    expect(res.status).toBe(400);

    const ok = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token: second, password: "newpassword1" });
    expect(ok.status).toBe(200);
  });

  test("6th request for the same email within the window -> 429", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
      expect(r.status).toBe(200);
    }
    const blocked = await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
    expect(blocked.status).toBe(429);
  });
});

describe("POST /api/auth/reset-password", () => {
  async function requestLink() {
    await request(app).post("/api/auth/forgot-password").send({ email: "buyer@example.com" });
    return lastEmailedToken();
  }

  test("valid token -> password changed (bcrypt-hashed) and token burned", async () => {
    const token = await requestLink();
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token, password: "brand-new-pass" });

    expect(res.status).toBe(200);
    const user = db.__state.users[0];
    expect(user.password).not.toBe("brand-new-pass");
    expect(await bcrypt.compare("brand-new-pass", user.password)).toBe(true);
    expect(db.__state.tokens).toHaveLength(0);
  });

  test("a token can't be used twice", async () => {
    const token = await requestLink();
    const body = { email: "buyer@example.com", token, password: "brand-new-pass" };
    expect((await request(app).post("/api/auth/reset-password").send(body)).status).toBe(200);
    expect((await request(app).post("/api/auth/reset-password").send(body)).status).toBe(400);
  });

  test("garbage token -> 400, password untouched", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token: "not-a-real-token", password: "brand-new-pass" });
    expect(res.status).toBe(400);
    expect(db.__state.users[0].password).toBe("old-hash");
  });

  test("expired token -> 400", async () => {
    const token = await requestLink();
    db.__state.tokens[0].expires = new Date(Date.now() - 1000);
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token, password: "brand-new-pass" });
    expect(res.status).toBe(400);
    expect(db.__state.users[0].password).toBe("old-hash");
  });

  test("valid token presented with a DIFFERENT email -> 400", async () => {
    const token = await requestLink();
    db.__state.users.push({ id: "u2", email: "other@example.com", password: "other-hash" });
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "other@example.com", token, password: "brand-new-pass" });
    expect(res.status).toBe(400);
    expect(db.__state.users[1].password).toBe("other-hash");
  });

  test("password shorter than 8 chars -> 400", async () => {
    const token = await requestLink();
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: "buyer@example.com", token, password: "short" });
    expect(res.status).toBe(400);
  });

  test("missing fields -> 400", async () => {
    const res = await request(app).post("/api/auth/reset-password").send({ email: "buyer@example.com" });
    expect(res.status).toBe(400);
  });
});
