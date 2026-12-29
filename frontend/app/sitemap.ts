import type { MetadataRoute } from "next";
import type { ApiProduct } from "../lib/types";

// Next.js auto-serves whatever this returns at /sitemap.xml — no separate
// route file needed. Runs at request time (not build time), so it always
// reflects whatever products/categories currently exist in the database.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// Build the sitemap per request so products added after the build (or a
// build done without the API reachable, as in Docker) are still listed.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/shipping-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/returns-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];

  // Category pages — same fixed list the rest of the site uses.
  const categorySlugs = ["shipyard", "deck", "bronze", "bearing", "babbit", "fabrication"];
  const categoryPages: MetadataRoute.Sitemap = categorySlugs.map((slug) => ({
    url: `${SITE_URL}/products/${slug}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  // Product pages — pulled live from the API so new products show up here
  // automatically without a code change. Excludes "bearing", which is a
  // services page rather than individually-slugged products.
  let productPages: MetadataRoute.Sitemap = [];
  try {
    const res = await fetch(`${API_URL}/api/products`, { next: { revalidate: 3600 } });
    if (res.ok) {
      const products: ApiProduct[] = await res.json();
      productPages = products
        .filter((p) => p.category?.slug && p.category.slug !== "bearing")
        .map((p) => ({
          url: `${SITE_URL}/products/${p.category?.slug}/${p.slug}`,
          lastModified: p.updatedAt,
          changeFrequency: "monthly",
          priority: 0.6,
        }));
    }
  } catch {
    // If the backend is unreachable when the sitemap is generated, still
    // serve the static + category pages rather than a 500.
  }

  return [...staticPages, ...categoryPages, ...productPages];
}
