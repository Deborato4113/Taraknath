// Thin wrapper around the backend API. All product/category data now lives
// in the database (see /backend) — this is the only place the frontend
// talks to it, and it also adapts the API's shape back to the
// {name, tag, desc, image, images, slug} shape the existing UI components
// were built around, so components didn't need to change.

import type { ApiCategory, ApiCategoryWithProducts, ApiProduct, CategoryData, Product } from "./types";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// While `next build` runs, the backend may be asleep or restarting (Render's
// free plan, or a push that redeploys both). It then answers 429/502/503/504
// or refuses the connection for a short time, so wait and try again for up to
// two minutes instead of failing the whole deploy. On the live site this is a
// normal single request, so visitors never wait for retries.
const BUILD_RETRY_MS = 120_000;
const RETRY_STATUSES = [429, 502, 503, 504];

async function fetchApi(path: string): Promise<Response> {
  const url = `${API_URL}${path}`;
  // Revalidate periodically instead of caching forever, since an admin
  // panel can change products later.
  const next = { revalidate: 60 };
  if (process.env.NEXT_PHASE !== "phase-production-build") return fetch(url, { next });

  const giveUpAt = Date.now() + BUILD_RETRY_MS;
  for (let attempt = 1; ; attempt++) {
    let problem: string;
    try {
      // The signal makes each retry a new request: without it, React hands
      // back the first (failed) response for the same address.
      const res = await fetch(url, attempt === 1 ? { next } : { next, signal: new AbortController().signal });
      if (!RETRY_STATUSES.includes(res.status) || Date.now() >= giveUpAt) return res;
      problem = String(res.status);
    } catch (err) {
      if (Date.now() >= giveUpAt) throw err;
      problem = "no connection";
    }
    const seconds = Math.min(attempt * 3, 15);
    console.log(`Backend not ready (${problem}) for ${path}, trying again in ${seconds}s`);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
}

export function adaptProduct(p: ApiProduct): Product {
  const urls = (p.images || []).map((img) => img.url);
  return {
    id: p.id, // needed for cart operations — Add to Cart posts this, not the slug
    slug: p.slug,
    sku: p.sku ?? null, // used for the product's structured data (JSON-LD)
    name: p.name,
    tag: p.tag,
    desc: p.description,
    image: urls[0] ?? null,
    images: urls,
    price: p.price,
    // Optional "original" price for the strikethrough + % off display.
    mrp: p.mrp ?? null,
    isBuyable: p.isBuyable,
    // Stock count for the "Only N left" / "Out of stock" badges, and review
    // summary for the star pill on cards. ratingAvg/ratingCount come from
    // the backend's attachRatings() helper.
    stock: typeof p.stock === "number" ? p.stock : null,
    ratingAvg: p.ratingAvg ?? null,
    ratingCount: p.ratingCount ?? 0,
    // Only present when the caller included category (e.g. the related-
    // products endpoint) — used to build a correct /products/<slug>/... link
    // for recommendations that can span more than one category (cart page).
    categorySlug: p.category?.slug ?? null,
  };
}

// Fetches one category (by slug) with its products, adapted to the shape
// CategoryPageClient/ProductDetailPage already expect.
// Returns null if the category doesn't exist (caller should notFound()).
export async function getCategory(slug: string): Promise<CategoryData | null> {
  const res = await fetchApi(`/api/categories/${slug}`);

  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to fetch category "${slug}": ${res.status}`);

  const data: ApiCategoryWithProducts = await res.json();
  return {
    slug: data.slug,
    name: data.name,
    tag: data.tag,
    blurb: data.blurb,
    items: (data.products || []).map(adaptProduct),
  };
}

// Fetches every category slug — used by generateStaticParams.
export async function getAllCategorySlugs(): Promise<string[]> {
  const res = await fetchApi("/api/categories");
  if (!res.ok) throw new Error(`Failed to fetch categories: ${res.status}`);
  const categories: ApiCategory[] = await res.json();
  return categories.map((c) => c.slug);
}

// Fetches a single product by slug, adapted to the {name, tag, desc, image,
// images} shape ProductDetailPage expects.
export async function getProductBySlug(slug: string): Promise<Product | null> {
  const res = await fetchApi(`/api/products/${slug}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to fetch product "${slug}": ${res.status}`);
  const data: ApiProduct = await res.json();
  return adaptProduct(data);
}
