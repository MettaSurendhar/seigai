import type { RequestHandler } from "express";
import { sendError } from "../http";

/** A small fixed-window limit per IP address. Enough for one server instance. */
export function rateLimit({ limit, windowMs }: { limit: number; windowMs: number }): RequestHandler {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    if (windows.size > 1000) {
      for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
    }
    const key = req.ip ?? "unknown";
    let window = windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      windows.set(key, window);
    }
    window.count += 1;
    if (window.count <= limit) return next();
    res.set("Retry-After", String(Math.ceil((window.resetAt - now) / 1000)));
    sendError(res, 429, "rate_limited", "Too many tries. Wait a minute, then try again.");
  };
}
