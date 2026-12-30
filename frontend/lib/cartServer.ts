import { getServerSession } from "next-auth";
import { authOptions } from "./authOptions";
import { backendFetch } from "./backendFetch";
import type { ApiProduct } from "./types";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET || "";

// What every call*Api helper below returns. T is the shape of the answer.
export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
}

interface CallOptions {
  method?: string;
  userId?: string;
  body?: Record<string, unknown>;
}

// Confirms there's a logged-in user for this request and returns their id,
// or null if there isn't one (caller should respond 401).
export async function getSessionUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

// Calls the backend's /api/cart routes with the internal secret + userId
// attached, so the backend can trust this request came from a
// session Next.js already verified.
export async function callCartApi<T = unknown>(
  path: string,
  { method = "GET", userId, body }: CallOptions = {}
): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}/api/cart${path}`);
  const isGetOrDelete = method === "GET" || method === "DELETE";

  if (isGetOrDelete && userId) url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: isGetOrDelete ? undefined : JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern as callCartApi, for /api/orders. GET is the only method that
// needs userId as a query param — create/verify send it in the body.
export async function callOrdersApi<T = unknown>(
  path: string,
  { method = "GET", userId, body }: CallOptions = {}
): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}/api/orders${path}`);
  if (method === "GET" && userId) url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: method === "GET" ? undefined : JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern, for /api/wishlist. DELETE takes the productId in the path
// (matching the backend route), GET/DELETE need userId as a query param.
export async function callWishlistApi<T = unknown>(
  path: string,
  { method = "GET", userId, body }: CallOptions = {}
): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}/api/wishlist${path}`);
  const isGetOrDelete = method === "GET" || method === "DELETE";

  if (isGetOrDelete && userId) url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: isGetOrDelete ? undefined : JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern, for /api/quotes.
export async function callQuotesApi<T = unknown>(
  path: string,
  { method = "GET", userId, body }: CallOptions = {}
): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}/api/quotes${path}`);
  if (method === "GET" && userId) url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: method === "GET" ? undefined : JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern, for /api/coupons. No userId involved — coupon validation
// isn't tied to a particular user, just to the cart subtotal at checkout.
export async function callCouponsApi<T = unknown>(
  path: string,
  { method = "POST", body }: Omit<CallOptions, "userId"> = {}
): Promise<ApiResult<T>> {
  const res = await backendFetch(`${API_URL}/api/coupons${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern, for /api/reviews. GET is public (no userId needed — a
// product's reviews are visible to anyone); POST/DELETE need userId, same
// as everywhere else here.
export async function callReviewsApi<T = unknown>(
  path: string,
  { method = "GET", userId, body, query }: CallOptions & { query?: Record<string, string> } = {}
): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}/api/reviews${path}`);
  if (query) Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  if (method === "DELETE" && userId) url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": INTERNAL_SECRET,
    },
    body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });

  const data: T = await res.json();
  return { ok: res.ok, status: res.status, data };
}

// Same pattern, for the public /api/products endpoint on the backend —
// used by the cart page's "Frequently bought together" section, which
// needs same-category recommendations client-side. No secret required on
// the backend for this route (it's public catalog data), but we still
// proxy through here so the frontend never hardcodes the backend's URL.
export async function fetchRelatedProducts({
  category,
  exclude = [],
  limit = 4,
}: {
  category: string;
  exclude?: string[];
  limit?: number;
}): Promise<ApiProduct[]> {
  const url = new URL(`${API_URL}/api/products/related`);
  url.searchParams.set("category", category);
  if (exclude.length) url.searchParams.set("exclude", exclude.join(","));
  url.searchParams.set("limit", String(limit));

  const res = await backendFetch(url.toString(), { cache: "no-store" });
  if (!res.ok) return [];
  return res.json();
}
