// Attaches { ratingAvg, ratingCount } to products so listing cards can show
// stars without the frontend making one /api/reviews call per product.
//
// One grouped query for the whole list (not one per product). Fails soft:
// if the reviews table isn't there yet (e.g. the schema hasn't been pushed
// to the database), products are still returned, just without ratings,
// rather than the whole product API returning a 500.
const { prisma } = require("./prisma");

function withEmptyRating(p) {
  return { ...p, ratingAvg: null, ratingCount: 0 };
}

// Accepts one product or an array; returns the same shape back.
async function attachRatings(products) {
  const isArray = Array.isArray(products);
  const list = isArray ? products : [products];
  if (list.length === 0) return products;

  try {
    const rows = await prisma.review.groupBy({
      by: ["productId"],
      where: { productId: { in: list.map((p) => p.id) } },
      _avg: { rating: true },
      _count: { rating: true },
    });
    const byId = new Map(rows.map((r) => [r.productId, r]));

    const enriched = list.map((p) => {
      const r = byId.get(p.id);
      return {
        ...p,
        ratingAvg: r && r._avg.rating != null ? Math.round(r._avg.rating * 10) / 10 : null,
        ratingCount: r ? r._count.rating : 0,
      };
    });
    return isArray ? enriched : enriched[0];
  } catch (err) {
    console.error("attachRatings failed (continuing without ratings):", err.message);
    const fallback = list.map(withEmptyRating);
    return isArray ? fallback : fallback[0];
  }
}

module.exports = { attachRatings };
