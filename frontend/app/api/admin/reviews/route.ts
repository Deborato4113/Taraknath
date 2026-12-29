import { NextResponse } from "next/server";
import { requireAdminSession, callAdminApi } from "../../../../lib/adminServer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const rating = new URL(request.url).searchParams.get("rating");
  const { ok, status, data } = await callAdminApi(`/reviews${rating ? `?rating=${encodeURIComponent(rating)}` : ""}`);
  return NextResponse.json(data, { status: ok ? 200 : status });
}
