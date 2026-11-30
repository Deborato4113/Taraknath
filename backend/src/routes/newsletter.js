const express = require("express");
const { prisma } = require("../lib/prisma");

const router = express.Router();

// Same trust model as the other routes — only the Next.js server calls this.
function requireInternalSecret(req, res, next) {
  const secret = req.headers["x-internal-secret"];
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

router.use(requireInternalSecret);

// Deliberately simple: one @, something either side, a dot in the domain.
// The real check is whether mail reaches them; this just catches typos.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// POST /api/newsletter — { email }
// Idempotent, and answers the same way whether or not the address was
// already subscribed, so the form can't be used to find out who is on the
// list.
router.post("/", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    await prisma.newsletterSubscriber.upsert({
      where: { email },
      update: {},
      create: { email },
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Couldn't subscribe right now. Please try again." });
  }
});

module.exports = router;
