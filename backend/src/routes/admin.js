const express = require("express");
const { prisma } = require("../lib/prisma");
const { publish } = require("../lib/mqtt");
const { sendOrderStatusEmail, LOW_STOCK_THRESHOLD } = require("../lib/email");

const router = express.Router();

// Same trust model as cart.js/orders.js: this API is only ever called by
// the Next.js server, which has already checked (via NextAuth session)
// that the caller is logged in AND has role === "ADMIN" — see
// frontend/lib/adminServer.js. The secret proves the request really came
// from that trusted server, not directly from someone's browser.
function requireInternalSecret(req, res, next) {
  const secret = req.headers["x-internal-secret"];
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

router.use(requireInternalSecret);

// ─────────────────────────────────────────────
// DASHBOARD STATS
// ─────────────────────────────────────────────

// Statuses where money has actually been collected.
const PAID_STATUSES = ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"];

// Day buckets use India time (IST, UTC+5:30), since that's when the shop's
// "today" starts — bucketing by UTC would push late-evening orders into the
// next day.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const istDayKey = (date) => new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

// GET /api/admin/stats
// Besides the four headline counters this returns what the dashboard
// charts need: 30 days of sales, the best sellers in that window, and
// buyable products that are running low on stock.
router.get("/stats", async (req, res) => {
  try {
    const DAYS = 30;
    const now = new Date();

    // Keys for the last 30 days, oldest first, so days with no orders still
    // appear on the chart as zero rather than being skipped.
    const keys = [];
    for (let i = DAYS - 1; i >= 0; i--) keys.push(istDayKey(new Date(now.getTime() - i * 86400000)));
    const since = new Date(Date.parse(`${keys[0]}T00:00:00Z`) - IST_OFFSET_MS);

    const [productCount, pendingOrders, allOrders, paidOrders, recentOrders, recentItems, lowStock] =
      await Promise.all([
        prisma.product.count(),
        prisma.order.count({ where: { status: "PENDING" } }),
        prisma.order.count(),
        prisma.order.findMany({ where: { status: { in: PAID_STATUSES } } }),
        prisma.order.findMany({
          where: { status: { in: PAID_STATUSES }, createdAt: { gte: since } },
          select: { total: true, createdAt: true },
        }),
        prisma.orderItem.findMany({
          where: { order: { status: { in: PAID_STATUSES }, createdAt: { gte: since } } },
          select: {
            quantity: true,
            price: true,
            product: { select: { id: true, name: true, slug: true, sku: true } },
          },
        }),
        prisma.product.findMany({
          where: { isBuyable: true, isPublished: true, stock: { lte: LOW_STOCK_THRESHOLD } },
          orderBy: { stock: "asc" },
          take: 10,
          select: { id: true, name: true, sku: true, stock: true },
        }),
      ]);

    const revenue = paidOrders.reduce((sum, o) => sum + Number(o.total), 0);

    const byDay = new Map(keys.map((k) => [k, { date: k, revenue: 0, orders: 0 }]));
    for (const o of recentOrders) {
      const bucket = byDay.get(istDayKey(new Date(o.createdAt)));
      if (bucket) {
        bucket.revenue += Number(o.total);
        bucket.orders += 1;
      }
    }
    const salesByDay = keys.map((k) => {
      const b = byDay.get(k);
      return { ...b, revenue: Math.round(b.revenue * 100) / 100 };
    });

    const byProduct = new Map();
    for (const item of recentItems) {
      if (!item.product) continue;
      const row = byProduct.get(item.product.id) || { ...item.product, units: 0, revenue: 0 };
      row.units += item.quantity;
      row.revenue += Number(item.price) * item.quantity;
      byProduct.set(item.product.id, row);
    }
    const topProducts = [...byProduct.values()]
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 5)
      .map((p) => ({ ...p, revenue: Math.round(p.revenue * 100) / 100 }));

    res.json({
      productCount,
      orderCount: allOrders,
      pendingOrders,
      revenue,
      salesByDay,
      salesWindowDays: DAYS,
      topProducts,
      lowStock,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

// ─────────────────────────────────────────────
// PRODUCTS (admin sees unpublished ones too)
// ─────────────────────────────────────────────

// An MRP below the selling price would show a nonsensical "negative
// discount", so reject it at save time. Blank values mean "not set".
function mrpBelowPrice(price, mrp) {
  if (price === "" || price == null || mrp === "" || mrp == null) return false;
  return Number(mrp) < Number(price);
}

// GET /api/admin/products
router.get("/products", async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { images: { orderBy: { position: "asc" } }, category: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// GET /api/admin/products/:id
router.get("/products/:id", async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: { orderBy: { position: "asc" } }, category: true },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch product" });
  }
});

// POST /api/admin/products
// { sku, name, slug, tag, description, price, isBuyable, stock, isPublished,
//   categoryId, images: [{url, position}] }
router.post("/products", async (req, res) => {
  try {
    const {
      sku, name, slug, tag, description,
      price, mrp, isBuyable, stock, isPublished,
      categoryId, images,
    } = req.body;

    if (!sku || !name || !slug || !description || !categoryId) {
      return res.status(400).json({ error: "sku, name, slug, description and categoryId are required" });
    }
    if (mrpBelowPrice(price, mrp)) {
      return res.status(400).json({ error: "MRP can't be lower than the selling price" });
    }

    const product = await prisma.product.create({
      data: {
        sku, name, slug, tag, description,
        price: price === "" || price == null ? null : price,
        mrp: mrp === "" || mrp == null ? null : mrp,
        isBuyable: !!isBuyable,
        stock: Number(stock) || 0,
        isPublished: isPublished !== false,
        categoryId,
        images: {
          create: (images || [])
            .filter((img) => img.url)
            .map((img, i) => ({ url: img.url, position: i })),
        },
      },
      include: { images: true, category: true },
    });

    res.status(201).json(product);
  } catch (err) {
    console.error(err);
    if (err.code === "P2002") {
      return res.status(409).json({ error: "SKU or slug already in use" });
    }
    res.status(500).json({ error: "Failed to create product" });
  }
});

// PUT /api/admin/products/:id — same body shape as POST
router.put("/products/:id", async (req, res) => {
  try {
    const {
      sku, name, slug, tag, description,
      price, mrp, isBuyable, stock, isPublished,
      categoryId, images,
    } = req.body;

    if (mrpBelowPrice(price, mrp)) {
      return res.status(400).json({ error: "MRP can't be lower than the selling price" });
    }

    // Replace the image set wholesale rather than diffing — simplest
    // correct behaviour for an admin form that submits the full list
    // every time.
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        sku, name, slug, tag, description,
        price: price === "" || price == null ? null : price,
        mrp: mrp === "" || mrp == null ? null : mrp,
        isBuyable: !!isBuyable,
        stock: Number(stock) || 0,
        isPublished: isPublished !== false,
        categoryId,
        images: {
          deleteMany: {},
          create: (images || [])
            .filter((img) => img.url)
            .map((img, i) => ({ url: img.url, position: i })),
        },
      },
      include: { images: true, category: true },
    });

    res.json(product);
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Product not found" });
    if (err.code === "P2002") return res.status(409).json({ error: "SKU or slug already in use" });
    res.status(500).json({ error: "Failed to update product" });
  }
});

// DELETE /api/admin/products/:id
router.delete("/products/:id", async (req, res) => {
  try {
    await prisma.product.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Product not found" });
    // Most likely cause: this product is referenced by existing order_items
    // (onDelete is not Cascade for that relation, on purpose — deleting a
    // product should never silently corrupt order history).
    if (err.code === "P2003") {
      return res.status(409).json({
        error: "Can't delete a product that appears in existing orders. Unpublish it instead.",
      });
    }
    res.status(500).json({ error: "Failed to delete product" });
  }
});

// ─────────────────────────────────────────────
// CATEGORIES (read-only here — just for the product form's dropdown)
// ─────────────────────────────────────────────

// GET /api/admin/categories
router.get("/categories", async (req, res) => {
  try {
    const categories = await prisma.category.findMany({ orderBy: { code: { sort: "asc", nulls: "first" } } });
    res.json(categories);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch categories" });
  }
});

// ─────────────────────────────────────────────
// ORDERS
// ─────────────────────────────────────────────

// PENDING, PAID and PROCESSING are all set automatically by the system
// (order creation and successful payment verification — see orders.js) and
// are deliberately NOT in this list: an admin should never be able to mark
// something "paid" by hand. This is only what the status dropdown may set.
const ADMIN_SETTABLE_STATUSES = ["SHIPPED", "DELIVERED", "CANCELLED"];
const ALL_STATUSES = ["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];

// GET /api/admin/orders
router.get("/orders", async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      include: {
        user: { select: { name: true, email: true } },
        address: true,
        items: { include: { product: { select: { name: true, sku: true } } } },
        payment: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch orders" });
  }
});

// Spreadsheet apps treat a cell starting with = + - or @ as a formula, so
// a customer who typed "=HYPERLINK(...)" as their name could run something
// on whoever opens the export. Prefixing a quote makes it plain text.
function csvCell(value) {
  let v = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

// GET /api/admin/orders/export.csv?status=PROCESSING&from=2026-10-01&to=2026-10-31
// One row per order. All filters optional. Defined before the
// "/orders/:id/..." routes purely for readability — there's no clash.
router.get("/orders/export.csv", async (req, res) => {
  try {
    const { status, from, to } = req.query;
    if (status && !ALL_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of ${ALL_STATUSES.join(", ")}` });
    }

    const createdAt = {};
    if (from) {
      const d = new Date(`${from}T00:00:00+05:30`);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: "from must be a date like 2026-10-01" });
      createdAt.gte = d;
    }
    if (to) {
      const d = new Date(`${to}T23:59:59.999+05:30`);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: "to must be a date like 2026-10-31" });
      createdAt.lte = d;
    }

    const orders = await prisma.order.findMany({
      where: { ...(status ? { status } : {}), ...(from || to ? { createdAt } : {}) },
      include: {
        user: { select: { name: true, email: true, phone: true } },
        address: true,
        coupon: { select: { code: true } },
        payment: { select: { razorpayPaymentId: true } },
        items: { include: { product: { select: { name: true, sku: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    const header = [
      "Order ID", "Date (IST)", "Status", "Customer", "Email", "Phone",
      "Items", "Subtotal", "Discount", "Total", "Coupon", "GSTIN", "Billing name",
      "Ship to city", "Ship to state", "Pincode", "Razorpay payment ID",
    ];

    const rows = orders.map((o) => [
      o.id,
      new Date(o.createdAt.getTime() + IST_OFFSET_MS).toISOString().replace("T", " ").slice(0, 16),
      o.status,
      o.user?.name || "",
      o.user?.email || "",
      o.address?.phone || o.user?.phone || "",
      o.items.map((i) => `${i.product?.name || "Item"} x${i.quantity}`).join("; "),
      Number(o.subtotal).toFixed(2),
      Number(o.discount).toFixed(2),
      Number(o.total).toFixed(2),
      o.coupon?.code || "",
      o.gstin || "",
      o.billingName || "",
      o.address?.city || "",
      o.address?.state || "",
      o.address?.pincode || "",
      o.payment?.razorpayPaymentId || "",
    ]);

    const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");

    res.set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${istDayKey(new Date())}.csv"`,
      "Cache-Control": "no-store",
    });
    // Leading BOM so Excel opens it as UTF-8 (names, ₹, etc.)
    res.send("\uFEFF" + csv);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to export orders" });
  }
});

// PUT /api/admin/orders/:id/status — { status }
router.put("/orders/:id/status", async (req, res) => {
  try {
    const { status } = req.body;

    if (!ADMIN_SETTABLE_STATUSES.includes(status)) {
      if (ALL_STATUSES.includes(status)) {
        return res.status(400).json({
          error: `${status} is set automatically by the payment system and can't be set manually. You can set: ${ADMIN_SETTABLE_STATUSES.join(", ")}.`,
        });
      }
      return res.status(400).json({ error: `status must be one of ${ADMIN_SETTABLE_STATUSES.join(", ")}` });
    }

    const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: "Order not found" });

    // Can't ship or deliver something that was never actually paid for.
    if (
      (status === "SHIPPED" || status === "DELIVERED") &&
      !["PAID", "PROCESSING", "SHIPPED"].includes(existing.status)
    ) {
      return res.status(400).json({
        error: `Can't mark an order as ${status} while it's still ${existing.status} — payment hasn't been confirmed yet.`,
      });
    }
    // Once delivered, cancelling no longer makes sense — use a refund
    // process outside the order status instead.
    if (status === "CANCELLED" && existing.status === "DELIVERED") {
      return res.status(400).json({ error: "Can't cancel an order that's already been delivered." });
    }

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status },
      include: { user: true },
    });

    // Fire-and-forget, same as order confirmation — the status change has
    // already succeeded in the database by this point, so an email
    // provider hiccup shouldn't turn into a 500 for the admin.
    sendOrderStatusEmail({ order, user: order.user, status }).catch(() => {});
    publish("orders/status", { orderId: order.id, status });

    // order.user includes the password hash (needed internally for the
    // email step above) — never let that leave this server.
    const { password, ...safeUser } = order.user;
    res.json({ ...order, user: safeUser });
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Order not found" });
    res.status(500).json({ error: "Failed to update order status" });
  }
});

// ─────────────────────────────────────────────
// REVIEW MODERATION
// ─────────────────────────────────────────────

// GET /api/admin/reviews?rating=1&limit=100 — newest first, with the
// product and author so an admin can judge a review without opening
// anything else. "rating" filters to one star value (handy for 1-2 star
// triage).
router.get("/reviews", async (req, res) => {
  try {
    const { rating, limit } = req.query;
    const take = Math.min(Math.max(Number(limit) || 100, 1), 300);

    const where = {};
    if (rating) {
      const r = Number(rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return res.status(400).json({ error: "rating must be a whole number from 1 to 5" });
      }
      where.rating = r;
    }

    const reviews = await prisma.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      include: {
        user: { select: { name: true, email: true } },
        product: { select: { id: true, name: true, slug: true, category: { select: { slug: true } } } },
      },
    });
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch reviews" });
  }
});

// DELETE /api/admin/reviews/:id — remove a review (spam, abuse, etc.)
router.delete("/reviews/:id", async (req, res) => {
  try {
    await prisma.review.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ error: "Review not found" });
    console.error(err);
    res.status(500).json({ error: "Failed to delete review" });
  }
});

// ─────────────────────────────────────────────
// NEWSLETTER SUBSCRIBERS
// ─────────────────────────────────────────────

// GET /api/admin/newsletter
router.get("/newsletter", async (req, res) => {
  try {
    const subscribers = await prisma.newsletterSubscriber.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, createdAt: true },
    });
    res.json({ count: subscribers.length, subscribers });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch subscribers" });
  }
});

// ─────────────────────────────────────────────
// BULK QUOTE REQUESTS (RFQs)
// ─────────────────────────────────────────────

const QUOTE_STATUSES = ["NEW", "CONTACTED", "CLOSED"];

// GET /api/admin/quote-requests
router.get("/quote-requests", async (req, res) => {
  try {
    const quotes = await prisma.quoteRequest.findMany({
      include: {
        user: { select: { name: true, email: true, phone: true } },
        items: { include: { product: { select: { name: true, sku: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json(quotes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch quote requests" });
  }
});

// PUT /api/admin/quote-requests/:id/status — { status }
router.put("/quote-requests/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    if (!QUOTE_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of ${QUOTE_STATUSES.join(", ")}` });
    }

    const quote = await prisma.quoteRequest.update({
      where: { id: req.params.id },
      data: { status },
    });

    res.json(quote);
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Quote request not found" });
    res.status(500).json({ error: "Failed to update quote request" });
  }
});

// ─────────────────────────────────────────────
// COUPONS
// ─────────────────────────────────────────────

// The admin form sends a plain date ("2026-12-31"). Read on its own, that
// means midnight UTC, which is 5:30 am in India, so the coupon would stop
// working on the morning of its last day. Make it last until that day ends.
function parseExpiry(value) {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59.999+05:30`) : new Date(value);
}

// GET /api/admin/coupons
router.get("/coupons", async (req, res) => {
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
    res.json(coupons);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch coupons" });
  }
});

// POST /api/admin/coupons
// { code, type: "PERCENT"|"FLAT", value, minOrderValue, maxDiscount, usageLimit, expiresAt, isActive }
router.post("/coupons", async (req, res) => {
  try {
    const { code, type, value, minOrderValue, maxDiscount, usageLimit, expiresAt, isActive } = req.body;

    if (!code || !type || value == null) {
      return res.status(400).json({ error: "code, type and value are required" });
    }
    if (!["PERCENT", "FLAT"].includes(type)) {
      return res.status(400).json({ error: "type must be PERCENT or FLAT" });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: code.trim().toUpperCase(),
        type,
        value: Number(value),
        minOrderValue: minOrderValue === "" || minOrderValue == null ? null : Number(minOrderValue),
        maxDiscount: maxDiscount === "" || maxDiscount == null ? null : Number(maxDiscount),
        usageLimit: usageLimit === "" || usageLimit == null ? null : Number(usageLimit),
        expiresAt: parseExpiry(expiresAt),
        isActive: isActive !== false,
      },
    });

    res.status(201).json(coupon);
  } catch (err) {
    console.error(err);
    if (err.code === "P2002") return res.status(409).json({ error: "That coupon code already exists" });
    res.status(500).json({ error: "Failed to create coupon" });
  }
});

// PUT /api/admin/coupons/:id — same body shape as POST; also used just to
// toggle isActive on/off from the list view.
router.put("/coupons/:id", async (req, res) => {
  try {
    const { code, type, value, minOrderValue, maxDiscount, usageLimit, expiresAt, isActive } = req.body;

    const data = {};
    if (code !== undefined) data.code = code.trim().toUpperCase();
    if (type !== undefined) data.type = type;
    if (value !== undefined) data.value = Number(value);
    if (minOrderValue !== undefined) data.minOrderValue = minOrderValue === "" || minOrderValue == null ? null : Number(minOrderValue);
    if (maxDiscount !== undefined) data.maxDiscount = maxDiscount === "" || maxDiscount == null ? null : Number(maxDiscount);
    if (usageLimit !== undefined) data.usageLimit = usageLimit === "" || usageLimit == null ? null : Number(usageLimit);
    if (expiresAt !== undefined) data.expiresAt = parseExpiry(expiresAt);
    if (isActive !== undefined) data.isActive = !!isActive;

    const coupon = await prisma.coupon.update({ where: { id: req.params.id }, data });
    res.json(coupon);
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Coupon not found" });
    if (err.code === "P2002") return res.status(409).json({ error: "That coupon code already exists" });
    res.status(500).json({ error: "Failed to update coupon" });
  }
});

// DELETE /api/admin/coupons/:id
router.delete("/coupons/:id", async (req, res) => {
  try {
    await prisma.coupon.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") return res.status(404).json({ error: "Coupon not found" });
    // A coupon already used on real orders can't be deleted (Order.couponId
    // has no onDelete: Cascade, on purpose — deleting it shouldn't corrupt
    // order history). Deactivate it instead.
    if (err.code === "P2003") {
      return res.status(409).json({
        error: "Can't delete a coupon that's already been used on an order. Deactivate it instead.",
      });
    }
    res.status(500).json({ error: "Failed to delete coupon" });
  }
});

module.exports = router;
