import { backendFetch } from "../../../../../lib/backendFetch";
import { NextResponse } from "next/server";
import { requireAdminSession } from "../../../../../lib/adminServer";

export const dynamic = "force-dynamic";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// GET /api/admin/orders/export?status=SHIPPED&from=2026-10-01&to=2026-10-31
// Admin-only. Passes the CSV straight through (callAdminApi assumes JSON).
export async function GET(request: Request) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const incoming = new URL(request.url).searchParams;
  const url = new URL(`${API_URL}/api/admin/orders/export.csv`);
  for (const key of ["status", "from", "to"]) {
    const value = incoming.get(key);
    if (value) url.searchParams.set(key, value);
  }

  const res = await backendFetch(url.toString(), {
    headers: { "x-internal-secret": process.env.INTERNAL_API_SECRET || "" },
    cache: "no-store",
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return NextResponse.json({ error: data.error || "Export failed" }, { status: res.status });
  }

  return new NextResponse(await res.text(), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": res.headers.get("content-disposition") || 'attachment; filename="orders.csv"',
      "Cache-Control": "no-store",
    },
  });
}
