import { NextResponse } from "next/server";
import { getSessionUserId, callWishlistApi } from "../../../../lib/cartServer";

type RouteContext = { params: { productId: string } };

export const dynamic = "force-dynamic";

export async function DELETE(request: Request, { params }: RouteContext) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { ok, status, data } = await callWishlistApi(`/${params.productId}`, { method: "DELETE", userId });
  return NextResponse.json(data, { status: ok ? 200 : status });
}
