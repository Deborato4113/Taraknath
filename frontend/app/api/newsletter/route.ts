import { backendFetch } from "../../../lib/backendFetch";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// POST /api/newsletter — { email }. Public (no login needed); the backend
// validates the address. Goes through here rather than straight from the
// browser so the internal secret stays on the server.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));

  try {
    const res = await backendFetch(`${API_URL}/api/newsletter`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": process.env.INTERNAL_API_SECRET || "",
      },
      body: JSON.stringify({ email: body.email }),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Couldn't subscribe right now. Please try again." }, { status: 502 });
  }
}
