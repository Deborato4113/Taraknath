// Failure-counting rate limiter for Express — no extra dependency.
//
// Only FAILED attempts are counted (by default any 4xx response), so a
// legitimate user who logs in correctly never burns down their own
// allowance; someone guessing passwords or order contacts does.
//
// Keys are chosen by the caller (an email, an order id…) rather than an IP
// on purpose: this API is only ever called by the Next.js server, so
// req.ip is the SAME address for every visitor, and an IP-based limit would
// lock everyone out at once. Limiting per-target (per account, per order)
// protects exactly the thing an attacker would be guessing against.
//
// State lives in memory and resets when the server restarts — fine for one
// instance; swap for express-rate-limit + Redis if this ever scales out.

function createFailureLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  keyFn,
  isFailure = (res) => res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 429,
  message = "Too many attempts. Please wait a few minutes and try again.",
  now = () => Date.now(),
} = {}) {
  const failures = new Map(); // key -> array of timestamps

  function recent(key) {
    const t = now();
    const list = (failures.get(key) || []).filter((ts) => t - ts < windowMs);
    if (list.length) failures.set(key, list);
    else failures.delete(key);
    return list;
  }

  function middleware(req, res, next) {
    let key;
    try {
      key = keyFn(req);
    } catch {
      key = null;
    }
    if (!key) return next();

    const list = recent(key);
    if (list.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now() - list[0])) / 1000));
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({ error: message });
    }

    res.on("finish", () => {
      if (!isFailure(res)) return;
      const updated = recent(key);
      updated.push(now());
      failures.set(key, updated);

      // Opportunistic cleanup so the map can't grow without bound
      if (failures.size > 5000) {
        const t = now();
        for (const [k, v] of failures) if (v.every((ts) => t - ts >= windowMs)) failures.delete(k);
      }
    });

    next();
  }

  middleware.reset = () => failures.clear();
  return middleware;
}

module.exports = { createFailureLimiter };
