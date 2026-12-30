// fetch() for server code that calls the backend.
//
// On Render's free plan the backend sleeps when nobody is using it. While it
// is asleep, Render itself may answer our server with a plain-text 429 (or a
// 502/503/504 page) instead of passing the request on. Reading that as JSON
// used to crash the page. Here it becomes a normal JSON answer (503) marked
// `backendWaking`, which tells the browser to wake the backend and repeat the
// request (see lib/wakeBackend.ts). The backend's own errors are always JSON
// and pass through unchanged.

const HOST_STATUSES = [429, 502, 503, 504];
// Reads only: give up before Vercel stops the function (10s on some plans).
const READ_TIMEOUT_MS = 9000;

function notReady(canRepeat: boolean): Response {
  return Response.json(
    {
      error: "Our server is starting up. Please try again in a minute.",
      ...(canRepeat ? { backendWaking: true } : {}),
    },
    { status: 503 }
  );
}

export async function backendFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const isRead = !init.method || init.method === "GET";
  let res: Response;
  try {
    res = await fetch(url, isRead ? { ...init, signal: AbortSignal.timeout(READ_TIMEOUT_MS) } : init);
  } catch (err) {
    console.error("Backend didn't answer:", err);
    return notReady(isRead);
  }

  const isJson = (res.headers.get("content-type") || "").includes("json");
  if (HOST_STATUSES.includes(res.status) && !isJson) {
    console.error(`Backend not reached: ${res.status} (${res.headers.get("x-render-routing") || "no routing header"})`);
    // A 429 was refused before reaching the backend, so repeating it is always
    // safe. After the others, an order or a change may already have been saved.
    return notReady(isRead || res.status === 429);
  }
  return res;
}
