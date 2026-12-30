// Standard protection for the API, written here rather than pulled in as packages:
// security headers on every response, and request limits that answer 429 with a Retry-After.

const MINUTE = 60 * 1000;

export const RATE_LIMITS = {
  // Everything under /api, per address: far above what a person clicking around sends
  api: { windowMs: MINUTE, max: 1200, message: 'Too many requests. Please wait a minute and try again.' },
  // Per signed-in account
  quoteRequests: { windowMs: MINUTE, max: 60, perUser: true, message: 'Too many quote requests at once. Please wait a minute.' },
  chatMessages: { windowMs: MINUTE, max: 60, perUser: true, message: "You're sending messages too quickly. Please wait a moment." },
  assistant: { windowMs: MINUTE, max: 20, perUser: true, message: 'The assistant needs a moment. Please try again in a minute.' }
};

/**
 * A fixed-window limiter kept in memory (it resets when the server restarts, which is fine for
 * flood protection). With `perUser` it counts per signed-in account, so it goes after authenticate.
 */
export function createRateLimiter({ windowMs, max, message, perUser = false, now = Date.now }) {
  const windows = new Map();
  let nextSweep = 0;

  return (req, res, next) => {
    const time = now();
    // Drop finished windows now and then, so the map stays small
    if (time >= nextSweep) {
      for (const [key, entry] of windows) if (entry.resetAt <= time) windows.delete(key);
      nextSweep = time + windowMs;
    }
    const key = perUser && req.user?.userId ? `user:${req.user.userId}` : `ip:${req.ip}`;
    let entry = windows.get(key);
    if (!entry || entry.resetAt <= time) {
      entry = { count: 0, resetAt: time + windowMs };
      windows.set(key, entry);
    }
    entry.count += 1;
    if (entry.count <= max) return next();
    res.set('Retry-After', String(Math.ceil((entry.resetAt - time) / 1000)));
    return res.status(429).json({ message });
  };
}

export const limit = (name) => createRateLimiter(RATE_LIMITS[name]);

// Uploaded files are left out of the frame and content rules: the site shows PDFs in frames
export function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!req.path.startsWith('/api/uploads')) {
    res.set('X-Frame-Options', 'DENY');
    res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}
