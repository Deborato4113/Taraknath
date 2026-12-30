const express = require("express");
const { prisma } = require("../lib/prisma");

const router = express.Router();

// Same trust model as cart.js/orders.js — only the Next.js server calls this.
function requireInternalSecret(req, res, next) {
  const secret = req.headers["x-internal-secret"];
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

router.use(requireInternalSecret);

const rupees = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const roundMoney = (n) => Math.round(n * 100) / 100;

// Why nobody can use this coupon right now, or null if it's live.
// (A cart that is simply too small is a separate case: see checkCoupon.)
function whyNotLive(coupon, now = new Date()) {
  if (!coupon.isActive) return "This coupon is no longer active";
  if (coupon.expiresAt && coupon.expiresAt < now) return "This coupon has expired";
  if (coupon.usageLimit != null && coupon.timesUsed >= coupon.usageLimit) {
    return "This coupon has reached its usage limit";
  }
  return null;
}

// The one place that decides whether a coupon applies to a cart and how much
// it takes off. The offer list, the Apply button and order creation
// (orders.js, through evaluateCoupon) all go through here, so they can never
// disagree with each other.
function checkCoupon(coupon, subtotal) {
  const notLive = whyNotLive(coupon);
  if (notLive) return { valid: false, message: notLive };

  if (coupon.minOrderValue != null && subtotal < Number(coupon.minOrderValue)) {
    return {
      valid: false,
      message: `This coupon needs a minimum order of ${rupees(coupon.minOrderValue)}`,
    };
  }

  let discount =
    coupon.type === "PERCENT" ? (subtotal * Number(coupon.value)) / 100 : Number(coupon.value);

  if (coupon.type === "PERCENT" && coupon.maxDiscount != null) {
    discount = Math.min(discount, Number(coupon.maxDiscount));
  }
  // Never let a coupon take off more than the order is worth.
  discount = roundMoney(Math.min(discount, subtotal));

  return {
    valid: true,
    coupon,
    discount,
    message:
      coupon.type === "PERCENT"
        ? `${Number(coupon.value)}% off applied`
        : `${rupees(coupon.value)} off applied`,
  };
}

async function evaluateCoupon(code, subtotal) {
  if (!code) return { valid: false, message: "Enter a coupon code" };

  const coupon = await prisma.coupon.findUnique({
    where: { code: code.trim().toUpperCase() },
  });

  if (!coupon) return { valid: false, message: "Invalid coupon code" };
  return checkCoupon(coupon, subtotal);
}

// GET /api/coupons/available?subtotal=28000
// Every coupon a customer could use, for the offer list at checkout. Read
// fresh from the database each time, so whatever the admin adds, switches
// off or deletes shows up on the next request.
//
// A coupon whose minimum order isn't reached yet is still returned, with
// eligible: false and how much more is needed, so the page can show it
// faded. Expired, switched-off and used-up coupons are left out.
router.get("/available", async (req, res) => {
  try {
    const subtotal = Number(req.query.subtotal);
    if (req.query.subtotal === undefined || !Number.isFinite(subtotal) || subtotal < 0) {
      return res.status(400).json({ error: "subtotal is required" });
    }

    const coupons = await prisma.coupon.findMany({ where: { isActive: true } });

    const offers = coupons
      .filter((c) => !whyNotLive(c))
      .map((c) => {
        const result = checkCoupon(c, subtotal);
        const min = c.minOrderValue != null ? Number(c.minOrderValue) : null;
        // Only what a customer needs to see. Usage counts stay private.
        return {
          code: c.code,
          type: c.type,
          value: Number(c.value),
          minOrderValue: min,
          maxDiscount: c.maxDiscount != null ? Number(c.maxDiscount) : null,
          expiresAt: c.expiresAt,
          eligible: result.valid,
          discount: result.valid ? result.discount : 0,
          amountNeeded: result.valid ? 0 : roundMoney(min - subtotal),
          message: result.message,
        };
      })
      // Usable ones first, biggest saving at the top; then the locked ones,
      // closest to being unlocked first.
      .sort(
        (a, b) =>
          Number(b.eligible) - Number(a.eligible) ||
          b.discount - a.discount ||
          a.amountNeeded - b.amountNeeded ||
          a.code.localeCompare(b.code)
      );

    res.json(offers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch coupons" });
  }
});

// POST /api/coupons/validate — { code, subtotal }
// Used by the checkout page to preview a discount before the order is
// actually placed. Doesn't touch timesUsed — that only happens once an
// order is genuinely created (see orders.js), so previewing a coupon can
// never burn down its usage limit.
router.post("/validate", async (req, res) => {
  try {
    const { code, subtotal } = req.body;
    if (subtotal == null) return res.status(400).json({ error: "subtotal is required" });

    const result = await evaluateCoupon(code, Number(subtotal));
    if (!result.valid) return res.status(400).json({ valid: false, message: result.message });

    res.json({
      valid: true,
      code: result.coupon.code,
      type: result.coupon.type,
      value: Number(result.coupon.value),
      discount: result.discount,
      message: result.message,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to validate coupon" });
  }
});

module.exports = router;
module.exports.evaluateCoupon = evaluateCoupon;
