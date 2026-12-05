import { Request, Response, NextFunction } from 'express';
import { AuditService } from '../services/audit.service';

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory per-IP rate limiter for Express routes.
 */
export function createIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [key, bucket] of buckets.entries()) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
    }

    const ip = AuditService.getClientIp(req) || 'unknown';
    const existing = buckets.get(ip);

    if (!existing || existing.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: options.message });
    }

    return next();
  };
}

export const authRateLimiter = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many authentication attempts from this IP. Please try again in a few minutes.',
});

export const apiRateLimiter = createIpRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 300,
  message: 'Rate limit exceeded. Please slow down requests and try again shortly.',
});
