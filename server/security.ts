import type { IncomingHttpHeaders } from 'node:http';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://games.cultiv.id',
  'http://localhost:3001',
  'http://localhost:5173',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:5173',
];

function buildAllowedOrigins(): Set<string> {
  const set = new Set<string>();
  const rawList = [...DEFAULT_ALLOWED_ORIGINS];
  const siteUrl = process.env.SITE_URL?.trim();
  if (siteUrl) rawList.push(siteUrl);
  const envOrigins = process.env.ALLOWED_ORIGINS;
  if (envOrigins) {
    for (const part of envOrigins.split(',')) {
      const trimmed = part.trim();
      if (trimmed) rawList.push(trimmed);
    }
  }
  for (const item of rawList) {
    try {
      set.add(new URL(item).origin);
    } catch {
      // Ignore malformed env origin entries
    }
  }
  return set;
}

export const ALLOWED_ORIGINS = buildAllowedOrigins();

export function isAllowedOrigin(originHeader: string | undefined): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  try {
    const normalized = new URL(originHeader.trim()).origin;
    return ALLOWED_ORIGINS.has(normalized);
  } catch {
    return false;
  }
}

export function isLoopbackIp(ip: string | undefined): boolean {
  if (!ip) return false;
  const clean = ip.trim().toLowerCase();
  return clean === '127.0.0.1' || clean === '::1' || clean === '::ffff:127.0.0.1';
}

function firstHeaderValue(value: string | string[] | undefined): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return '';
}

export function getClientIp(
  remoteAddr: string | undefined,
  headers: IncomingHttpHeaders,
): string {
  const fallback = (remoteAddr ?? 'unknown').trim() || 'unknown';
  if (!isLoopbackIp(remoteAddr)) {
    return fallback;
  }
  const cfIp = firstHeaderValue(headers['cf-connecting-ip']).trim();
  if (cfIp && cfIp.length <= 64) {
    return cfIp;
  }
  const xff = firstHeaderValue(headers['x-forwarded-for']);
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first && first.length <= 64) {
      return first;
    }
  }
  return fallback;
}

export function isSecureProxyRequest(
  protocol: string,
  remoteAddr: string | undefined,
  headers: IncomingHttpHeaders,
): boolean {
  if (process.env.FORCE_SECURE_COOKIE === 'true') return true;
  if (protocol === 'https') return true;
  if (isLoopbackIp(remoteAddr)) {
    const xfProto = firstHeaderValue(headers['x-forwarded-proto']).trim().toLowerCase();
    if (xfProto.split(',')[0]?.trim() === 'https') return true;
  }
  return false;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  check: (key: string) => RateLimitResult;
}

export function createRateLimiter(opts: {
  max: number;
  windowMs: number;
  maxBuckets?: number;
}): RateLimiter {
  const maxBuckets = opts.maxBuckets ?? 10_000;
  const buckets = new Map<string, number[]>();

  const prune = (now: number) => {
    const cutoff = now - opts.windowMs;
    for (const [k, hits] of buckets.entries()) {
      const kept = hits.filter((t) => t > cutoff);
      if (kept.length === 0) {
        buckets.delete(k);
      } else {
        buckets.set(k, kept);
      }
    }
  };

  const timer = setInterval(() => prune(Date.now()), 5 * 60_000);
  timer.unref?.();

  return {
    check(key: string): RateLimitResult {
      const now = Date.now();
      const cutoff = now - opts.windowMs;
      const prev = buckets.get(key) ?? [];
      const hits = prev.filter((t) => t > cutoff);

      if (hits.length >= opts.max) {
        const oldest = hits[0] ?? now;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000));
        buckets.set(key, hits);
        return { allowed: false, remaining: 0, retryAfterSec };
      }

      if (!buckets.has(key) && buckets.size >= maxBuckets) {
        prune(now);
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) buckets.delete(oldestKey);
        }
      }

      hits.push(now);
      buckets.set(key, hits);
      return {
        allowed: true,
        remaining: Math.max(0, opts.max - hits.length),
        retryAfterSec: 0,
      };
    },
  };
}

export function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function logSecurityEvent(event: string, meta?: Record<string, unknown>) {
  const safeMeta: Record<string, unknown> = {};
  if (meta) {
    for (const [k, v] of Object.entries(meta)) {
      if (/pass|token|secret|cookie|authorization/i.test(k)) continue;
      if (typeof v === 'string') {
        safeMeta[k] = v.slice(0, 180);
      } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
        safeMeta[k] = v;
      }
    }
  }
  console.warn(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: 'security',
      event,
      ...safeMeta,
    }),
  );
}
