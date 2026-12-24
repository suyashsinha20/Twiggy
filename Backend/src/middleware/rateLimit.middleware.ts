import type { Request, Response, NextFunction } from "express";
import { loadEnv } from "../config/env.js";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export const createRateLimiter = (options: {
  windowMs?: number;
  max: number;
  message?: string;
}) => {
  const buckets = new Map<string, RateLimitBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const windowMs = options.windowMs ?? loadEnv().RATE_LIMIT_WINDOW_MS;
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader("X-RateLimit-Limit", String(options.max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (bucket.count > options.max) {
      const retryAfterSec = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        success: false,
        message:
          options.message || "Too many requests. Please try again later.",
      });
    }

    next();
  };
};

export const authRateLimiter = createRateLimiter({
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 50,
  message: "Too many authentication attempts. Please try again later.",
});

export const sensitiveRouteRateLimiter = createRateLimiter({
  max: Number(process.env.SENSITIVE_RATE_LIMIT_MAX) || 60,
  message: "Too many requests to this endpoint. Please try again later.",
});
