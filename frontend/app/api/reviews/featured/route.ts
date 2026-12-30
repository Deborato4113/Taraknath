import { backendFetch } from "../../../../lib/backendFetch";
import { NextResponse } from "next/server";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// GET /api/reviews/featured — public. Real customer reviews for the home
// page. Cached for 5 minutes since it doesn't need to be live; any failure
// quietly becomes an empty list so the home page just hides the section.
export async function GET() {
  try {
    const res = await backendFetch(`${API_URL}/api/reviews/featured`, {
      headers: { "x-internal-secret": process.env.INTERNAL_API_SECRET || "" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return NextResponse.json([]);
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json([]);
  }
}
