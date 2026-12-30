// Browser side of waking a sleeping backend (see lib/backendFetch.ts).
// Render accepts a wake-up from a visitor's browser, but may refuse one from
// Vercel's servers, so the browser does it.

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const GIVE_UP_MS = 90_000;
// Render puts the backend to sleep after 15 quiet minutes.
export const AWAKE_FOR_MS = 10 * 60_000;
// If waking failed, don't hold up every click for another 90 seconds.
const RETRY_AFTER_FAILURE_MS = 2 * 60_000;

let realFetch: typeof fetch | null = null;
let current: Promise<boolean> | null = null;
let lastAwake = 0;
let lastFailure = 0;

// Requests waiting for the backend, for the notice in BackendWaker.
let waiting = 0;
const listeners = new Set<() => void>();
export const isWaiting = () => waiting > 0;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function changeWaiting(by: number) {
  waiting += by;
  listeners.forEach((l) => l());
}

async function poll(): Promise<boolean> {
  const giveUpAt = Date.now() + GIVE_UP_MS;
  while (Date.now() < giveUpAt) {
    try {
      const res = await (realFetch || fetch)(`${API_URL}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(Math.max(1000, giveUpAt - Date.now())),
      });
      if (res.ok) {
        lastAwake = Date.now();
        return true;
      }
    } catch {
      // still asleep: Render's refusal shows up here as a failed request
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  lastFailure = Date.now();
  return false;
}

// Resolves true once the backend answers, or false after 90 seconds.
export function wakeBackend(): Promise<boolean> {
  current ??= poll().finally(() => {
    current = null;
  });
  return current;
}

export const isAwake = () => Date.now() - lastAwake < AWAKE_FOR_MS;

// Same, but shows the "starting up" notice while waiting.
export async function waitForBackend(): Promise<boolean> {
  changeWaiting(1);
  try {
    return await wakeBackend();
  } finally {
    changeWaiting(-1);
  }
}

// Before a change is sent: make sure someone is there to receive it.
export async function ensureAwake(): Promise<void> {
  if (isAwake() || Date.now() - lastFailure < RETRY_AFTER_FAILURE_MS) return;
  await waitForBackend();
}

async function saysWaking(res: Response, isRead: boolean): Promise<boolean> {
  if (res.status === 504) return isRead;
  if (res.status !== 503) return false;
  const data: { backendWaking?: boolean } | null = await res.clone().json().catch(() => null);
  return data?.backendWaking === true;
}

// Wraps the browser's fetch so every page recovers from a sleeping backend by
// itself: the request waits for the wake-up, then runs again (once).
export function installFetchRecovery() {
  if (typeof window === "undefined" || realFetch) return;
  const original = window.fetch.bind(window);
  realFetch = original;

  window.fetch = async (input, init) => {
    if (input instanceof Request) return original(input, init);
    const url = new URL(input, window.location.href);
    const ownApi =
      url.origin === window.location.origin &&
      url.pathname.startsWith("/api/") &&
      !url.pathname.startsWith("/api/auth/") && // NextAuth: see lib/signInAwake.ts
      url.pathname !== "/api/contact"; // doesn't use the backend
    const direct = url.origin === new URL(API_URL, window.location.href).origin;
    if (!ownApi && !direct) return original(input, init);

    const isRead = !init?.method || init.method === "GET";
    if (!isRead) await ensureAwake();

    let res: Response;
    try {
      res = await original(input, init);
    } catch (err) {
      const cancelled = init?.signal?.aborted;
      if (cancelled || !direct || !isRead || isAwake()) throw err;
      await waitForBackend();
      return original(input, init);
    }
    if (!ownApi || !(await saysWaking(res, isRead))) return res;
    lastAwake = 0;
    await waitForBackend();
    return original(input, init);
  };
}
