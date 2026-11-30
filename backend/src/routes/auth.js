const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { prisma } = require("../lib/prisma");
const firebaseAdmin = require("../lib/firebaseAdmin");
const { sendPasswordResetEmail } = require("../lib/email");
const { createFailureLimiter } = require("../lib/rateLimit");

const router = express.Router();

// ── Password reset helpers ──────────────────────────────────────────────
// Reset tokens live in the VerificationToken table (already in the schema,
// and unused otherwise since sessions are JWT-based), so this feature needs
// no schema change. Only a SHA-256 hash of the token is stored: if the
// table ever leaked, the hashes alone couldn't be used to reset anyone's
// password — the raw token only ever exists in the emailed link.
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

const resetIdentifier = (email) => `password-reset:${email}`;
const hashToken = (raw) => crypto.createHash("sha256").update(raw).digest("hex");

// Tiny in-memory rate limiter — enough to stop someone hammering the reset
// endpoints for one email address. Keyed by IP + email rather than IP alone
// on purpose: behind a hosting proxy every request can appear to come from
// the same IP, and an IP-only limit would then lock out EVERY user at once.
// Resets on server restart, which is acceptable at this scale; swap for
// express-rate-limit + Redis if this ever runs on multiple instances.
const hits = new Map();
function tooManyRequests(key, max, windowMs) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    // Opportunistic cleanup so the map can't grow forever
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return recent.length > max;
}

// Brute-force guard for password login: 10 FAILED attempts per email per
// 15 minutes, then 429 until the window passes. Counted per email (not per
// IP) because every request arrives from the Next.js server's one address.
// Successful logins aren't counted, so the real owner isn't locked out by
// their own correct password; the trade-off is that someone who keeps
// guessing a victim's email can briefly block that victim's logins too.
const loginLimiter = createFailureLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: (req) => (req.body?.email ? `login:${String(req.body.email).trim().toLowerCase()}` : null),
  message: "Too many failed login attempts. Please wait a few minutes, or use 'Forgot password'.",
});

// Strips the password hash off a user object before it ever leaves this server
function toSafeUser(user) {
  const { password, ...safe } = user;
  return safe;
}

// POST /api/auth/register — { name, email, password }
router.post("/register", async (req, res) => {
  try {
    const { name, password } = req.body;
    // Postgres compares text case-sensitively (MySQL didn't), so always
    // store and look up emails in lowercase.
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: { name, email, password: hashed },
    });

    res.status(201).json(toSafeUser(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to register" });
  }
});

// POST /api/auth/login — { email, password }
// Called by NextAuth's Credentials provider on the frontend, not by the
// browser directly. Returns the user (no password) on success.
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { password } = req.body;
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    // Same error for "no such user" and "wrong password" — don't reveal
    // which one it was, that just helps someone enumerate real emails.
    if (!user || !user.password) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    res.json(toSafeUser(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to log in" });
  }
});

// POST /api/auth/firebase-login — { idToken }
// Called by NextAuth's "firebase" Credentials provider after the browser
// completes the Google sign-in popup via Firebase. We verify the token
// with Google (never trust it just because the browser sent it), then:
//   - existing user (matched by email) → log them in
//   - no such user → create one on the spot, same as clicking "Continue
//     with Google" auto-registers you on most commercial sites
router.post("/firebase-login", async (req, res) => {
  try {
    if (!firebaseAdmin.apps.length) {
      return res.status(500).json({
        error:
          "Server is missing Firebase Admin credentials. See backend/src/lib/firebaseAdmin.js for setup steps.",
      });
    }

    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: "idToken is required" });
    }

    // Throws if the token is invalid, expired, or wasn't issued for this
    // Firebase project — that's what actually proves this is a real,
    // Google-verified sign-in and not just a forged request.
    const decoded = await firebaseAdmin.auth().verifyIdToken(idToken);

    const email = decoded.email ? String(decoded.email).trim().toLowerCase() : decoded.email;
    if (!email) {
      return res.status(400).json({ error: "Google account has no email" });
    }
    if (decoded.email_verified === false) {
      return res.status(403).json({ error: "Google email is not verified" });
    }

    let user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      // First time we've seen this email — register them automatically.
      // No password: this account can only ever sign in via Google.
      user = await prisma.user.create({
        data: {
          name: decoded.name || email.split("@")[0],
          email,
          image: decoded.picture || null,
          emailVerified: new Date(),
        },
      });
    } else if (!user.image && decoded.picture) {
      // Existing account (e.g. originally signed up with email/password)
      // now also using Google — pick up their profile photo if they
      // didn't already have one.
      user = await prisma.user.update({
        where: { id: user.id },
        data: { image: decoded.picture },
      });
    }

    res.json(toSafeUser(user));
  } catch (err) {
    console.error("Firebase login error:", err);
    res.status(401).json({ error: "Invalid or expired Google sign-in" });
  }
});

// POST /api/auth/forgot-password — { email }
// ALWAYS answers with the same message whether or not the email has an
// account, so this endpoint can't be used to find out who's registered.
router.post("/forgot-password", async (req, res) => {
  const GENERIC = { message: "If an account exists for that email, a reset link is on its way." };

  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Email is required" });

    if (tooManyRequests(`forgot|${req.ip}|${email}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({ error: "Too many requests. Please try again in a few minutes." });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.json(GENERIC);

    const raw = crypto.randomBytes(32).toString("hex");

    // One live reset link per account — requesting a new one voids the old.
    await prisma.verificationToken.deleteMany({ where: { identifier: resetIdentifier(email) } });
    await prisma.verificationToken.create({
      data: {
        identifier: resetIdentifier(email),
        token: hashToken(raw),
        expires: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    });

    const resetUrl = `${FRONTEND_URL}/reset-password?token=${raw}&email=${encodeURIComponent(email)}`;
    // Not awaited: keeps the response time the same for existing and
    // non-existing accounts, and a failed email shouldn't surface as an error.
    sendPasswordResetEmail({ to: email, name: user.name, resetUrl }).catch(() => {});

    res.json(GENERIC);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// POST /api/auth/reset-password — { email, token, password }
router.post("/reset-password", async (req, res) => {
  const INVALID = { error: "This reset link is invalid or has expired. Please request a new one." };

  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const { token, password } = req.body;

    if (!email || !token || !password) {
      return res.status(400).json({ error: "Email, token and new password are required" });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    if (tooManyRequests(`reset|${req.ip}|${email}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ error: "Too many attempts. Please try again in a few minutes." });
    }

    const record = await prisma.verificationToken.findUnique({
      where: { token: hashToken(String(token)) },
    });

    // Same response for every failure mode (no such token, wrong email,
    // expired) so none of them leaks anything.
    if (!record || record.identifier !== resetIdentifier(email) || record.expires < new Date()) {
      return res.status(400).json(INVALID);
    }

    const hashed = await bcrypt.hash(password, 10);
    await prisma.user.update({ where: { email }, data: { password: hashed } });

    // Single use — burn every outstanding reset token for this account.
    await prisma.verificationToken.deleteMany({ where: { identifier: resetIdentifier(email) } });

    res.json({ message: "Password updated. You can now log in." });
  } catch (err) {
    console.error(err);
    // user.update throws P2025 if the account vanished between steps
    res.status(400).json(INVALID);
  }
});

module.exports = router;
