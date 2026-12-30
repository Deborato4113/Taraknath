import { backendFetch } from "../../../../lib/backendFetch";
import { NextResponse } from "next/server";
import { getSessionUserId } from "../../../../lib/cartServer";

type RouteContext = { params: Promise<{ id: string }> };

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET || "";

export const dynamic = "force-dynamic";

export async function PUT(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json();

  const res = await backendFetch(`${API_URL}/api/addresses/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-internal-secret": INTERNAL_SECRET },
    body: JSON.stringify({ ...body, userId }),
    cache: "no-store",
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const url = new URL(`${API_URL}/api/addresses/${id}`);
  url.searchParams.set("userId", userId);

  const res = await backendFetch(url.toString(), {
    method: "DELETE",
    headers: { "x-internal-secret": INTERNAL_SECRET },
    cache: "no-store",
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
