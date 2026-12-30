import { NextResponse } from "next/server";
import { getSessionUserId, callCouponsApi } from "../../../../lib/cartServer";
import type { CouponOffer } from "../../../../lib/types";

export const dynamic = "force-dynamic";

// GET /api/coupons/available?subtotal=28000 — the offer list at checkout.
// Requires login, like the rest of checkout.
export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const subtotal = new URL(request.url).searchParams.get("subtotal") || "";
  const { ok, status, data } = await callCouponsApi<CouponOffer[]>(
    `/available?subtotal=${encodeURIComponent(subtotal)}`,
    { method: "GET" }
  );
  return NextResponse.json(data, { status: ok ? 200 : status });
}
