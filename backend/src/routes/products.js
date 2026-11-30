const express = require("express");
const { prisma } = require("../lib/prisma");
const { attachRatings } = require("../lib/ratings");

const router = express.Router();

// GET /api/products?category=deck&q=bush&minPrice=100&maxPrice=5000&inStock=true&sort=price_asc&limit=6
// Add &page=1&pageSize=12 to get { items, total, page, pageSize, totalPages } instead of a plain array.
// All filters are optional and combine — used by both the per-category
// pages (category only) and the /products search page (any combination).
router.get("/", async (req, res) => {
  try {
    const { category, q, minPrice, maxPrice, inStock, sort, limit } = req.query;

    const where = {
      isPublished: true,
      ...(category ? { category: { slug: category } } : {}),
      ...(inStock === "true" ? { stock: { gt: 0 } } : {}),
    };

    if (q) {
      // `mode: "insensitive"` makes Postgres match like MySQL did
      // ("locker" finds "Locker"); without it Postgres is case-sensitive.
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
      ];
    }

    if (minPrice || maxPrice) {
      where.price = {
        ...(minPrice ? { gte: Number(minPrice) } : {}),
        ...(maxPrice ? { lte: Number(maxPrice) } : {}),
      };
    }

    // Explicit NULL placement and an `id` tie-breaker: MySQL and Postgres
    // order NULL prices and equal timestamps differently, and the seeded
    // products share timestamps. These keep the order exactly as it was on
    // MySQL (quote-only / no-price items first when ascending, last when
    // descending) and keep paging stable.
    const orderBy =
      sort === "price_asc" ? [{ price: { sort: "asc", nulls: "first" } }, { id: "asc" }] :
      sort === "price_desc" ? [{ price: { sort: "desc", nulls: "last" } }, { id: "asc" }] :
      sort === "newest" ? [{ createdAt: "desc" }, { id: "desc" }] :
      [{ createdAt: "asc" }, { id: "asc" }]; // default — original display order

    // Paged mode — used by the /products page's "Load more". Only switches
    // on when `page` is sent, so every existing caller that expects a plain
    // array keeps getting exactly that.
    if (req.query.page !== undefined) {
      const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
      const pageSize = Math.min(Math.max(Math.floor(Number(req.query.pageSize)) || 12, 1), 48);

      const [total, items] = await Promise.all([
        prisma.product.count({ where }),
        prisma.product.findMany({
          where,
          include: {
            images: { orderBy: { position: "asc" } },
            category: true,
          },
          orderBy,
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);

      return res.json({
        items: await attachRatings(items),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    }

    // Optional cap, used by the header's search-suggestion dropdown so it
    // doesn't download every match just to show the first few.
    const take = Number(limit) > 0 ? Math.min(Number(limit), 50) : undefined;

    const products = await prisma.product.findMany({
      where,
      include: {
        images: { orderBy: { position: "asc" } },
        category: true,
      },
      orderBy,
      ...(take ? { take } : {}),
    });

    res.json(await attachRatings(products));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// GET /api/products/related?category=deck&exclude=id1,id2&limit=4
// Powers "You may also like" (product page) and "Frequently bought
// together" (cart page) — both are just "other published, buyable
// products in the same category(ies)". Kept intentionally simple: no ML,
// just same-category, in-stock-first ordering. Must be declared BEFORE
// the /:slug route below, otherwise Express would try to match "related"
// itself as a product slug.
router.get("/related", async (req, res) => {
  try {
    const { category, exclude, limit } = req.query;
    if (!category) return res.json([]);

    // Supports one category slug or a comma-separated list, so the cart
    // page can ask for recommendations spanning every category currently
    // in the cart in a single request.
    const categorySlugs = category.split(",").map((s) => s.trim()).filter(Boolean);
    const excludeIds = (exclude || "").split(",").map((s) => s.trim()).filter(Boolean);
    const take = Math.min(Number(limit) || 4, 12);

    const products = await prisma.product.findMany({
      where: {
        isPublished: true,
        isBuyable: true,
        category: { slug: { in: categorySlugs } },
        ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}),
      },
      include: {
        images: { orderBy: { position: "asc" }, take: 1 },
        category: true,
      },
      orderBy: [{ stock: "desc" }, { createdAt: "desc" }],
      take,
    });

    res.json(await attachRatings(products));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch related products" });
  }
});

// GET /api/products/:slug — used on /products/[category]/[productId] page
router.get("/:slug", async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      include: {
        images: { orderBy: { position: "asc" } },
        category: true,
      },
    });

    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    res.json(await attachRatings(product));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch product" });
  }
});

module.exports = router;
