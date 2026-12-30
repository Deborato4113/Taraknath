import { backendFetch } from "../../../../../lib/backendFetch";
import { NextResponse } from "next/server";
import { getSessionUserId } from "../../../../../lib/cartServer";

type RouteContext = { params: Promise<{ orderId: string }> };

export const dynamic = "force-dynamic";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// GET /api/orders/:orderId/invoice — streams the GST invoice PDF.
// callOrdersApi() assumes a JSON response, so this one talks to the
// backend directly and passes the PDF bytes through untouched.
export async function GET(request: Request, { params }: RouteContext) {
  const { orderId } = await params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const url = new URL(`${API_URL}/api/orders/${encodeURIComponent(orderId)}/invoice`);
  url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    headers: { "x-internal-secret": process.env.INTERNAL_API_SECRET || "" },
    cache: "no-store",
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return NextResponse.json({ error: data.error || "Could not generate the invoice" }, { status: res.status });
  }

  return new NextResponse(await res.arrayBuffer(), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": res.headers.get("content-disposition") || 'attachment; filename="invoice.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
