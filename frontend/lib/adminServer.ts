import { getServerSession } from "next-auth";
import { authOptions } from "./authOptions";
import { backendFetch } from "./backendFetch";
import type { ApiResult } from "./cartServer";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET || "";

// Confirms there's a logged-in user AND that they're an admin. Returns the
// session if so, or null otherwise — every /api/admin/* route and every
// page under /admin should refuse to do anything if this comes back null.
export async function requireAdminSession() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "ADMIN") return null;
  return session;
}

// Same forwarding pattern as callCartApi/callOrdersApi in cartServer.ts —
// the backend trusts this because only this Next.js server holds
// INTERNAL_API_SECRET, and we've already checked role === "ADMIN" above
// before ever calling this.
//
// T is the shape you expect back, e.g. callAdminApi<ApiProduct>("/products/1").
export async function callAdminApi<T = unknown>(
  path: string,
  { method = "GET", body }: { method?: string; body?: unknown } = {}
): Promise<ApiResult<T>> {
  const res = await backendFetch(`${API_URL}/api/admin${path}`, {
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
