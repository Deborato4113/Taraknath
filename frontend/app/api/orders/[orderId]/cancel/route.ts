import { NextResponse } from "next/server";
import { getSessionUserId, callOrdersApi } from "../../../../../lib/cartServer";

type RouteContext = { params: Promise<{ orderId: string }> };

export const dynamic = "force-dynamic";

// POST /api/orders/:orderId/cancel — customer cancels their own order.
// The backend decides whether it's still cancellable (before shipping)
// and handles the refund; this only checks who's asking.
export async function POST(request: Request, { params }: RouteContext) {
  const { orderId } = await params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { ok, status, data } = await callOrdersApi(`/${orderId}/cancel`, { method: "POST", userId });
  return NextResponse.json(data, { status: ok ? 200 : status });
}
