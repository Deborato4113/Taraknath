import { NextResponse } from "next/server";
import { getSessionUserId, callOrdersApi } from "../../../../../lib/cartServer";

type RouteContext = { params: Promise<{ orderId: string }> };

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: RouteContext) {
  const { orderId } = await params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { ok, status, data } = await callOrdersApi(`/${orderId}/reorder`, { method: "POST", userId });
  return NextResponse.json(data, { status: ok ? 200 : status });
}
