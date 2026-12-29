// Production-grade in-memory rate limiter with sliding expiration and automatic cleanup.

interface RateBucket {
  n: number; // Hit count
  t: number; // Window start timestamp
}

const hits = new Map<string, RateBucket>();
const MAX_MAP_SIZE = 10000;

/**
 * Extracts a dependable client IP from proxy and direct request headers.
 */
export function getClientIp(req?: Request): string {
  if (!req?.headers) return '127.0.0.1';
  // Prefer Vercel's platform-set client IP header (not spoofable by clients)
  const vercelIp = req.headers.get('x-vercel-forwarded-for');
  if (vercelIp) {
    const ips = vercelIp.split(',').map((s) => s.trim()).filter(Boolean);
    if (ips.length > 0) return ips[0].slice(0, 64);
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim().slice(0, 64);
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const ips = forwarded.split(',').map((s) => s.trim()).filter(Boolean);
    // Use rightmost proxy-appended IP to resist client-spoofed leading values
    if (ips.length > 0) return ips[ips.length - 1].slice(0, 64);
  }
  return '127.0.0.1';
}

/**
 * Prunes expired entries and enforces a hard memory cap against IP-spoofing DDoS.
 */
function pruneExpired(now: number, windowMs: number): void {
  if (hits.size > MAX_MAP_SIZE / 2) {
    for (const [k, v] of hits.entries()) {
      if (now - v.t > windowMs) {
        hits.delete(k);
      }
    }
  }
  if (hits.size >= MAX_MAP_SIZE) {
    const toRemove = Math.ceil(MAX_MAP_SIZE * 0.2);
    let removed = 0;
    for (const key of hits.keys()) {
      hits.delete(key);
      if (++removed >= toRemove) break;
    }
  }
}

/**
 * Checks rate limit for a given bucket and client IP.
 * Returns true if the client has exceeded the maximum allowed requests in the time window.
 */
export function isLimited(req: Request, bucket: string, max: number, windowMs: number): boolean {
  const ip = getClientIp(req);
  const k = `${bucket}:${ip}`;
  const now = Date.now();

  pruneExpired(now, windowMs);

  const h = hits.get(k);
  if (!h || now - h.t > windowMs) {
    hits.set(k, { n: 1, t: now });
    return false;
  }

  h.n++;
  return h.n > max;
}

/**
 * Checks rate limit for an arbitrary normalized key (e.g. recipient email address).
 */
export function isKeyLimited(key: string, bucket: string, max: number, windowMs: number): boolean {
  const safeKey = key.trim().toLowerCase().slice(0, 128);
  const k = `${bucket}:key:${safeKey}`;
  const now = Date.now();

  pruneExpired(now, windowMs);

  const h = hits.get(k);
  if (!h || now - h.t > windowMs) {
    hits.set(k, { n: 1, t: now });
    return false;
  }

  h.n++;
  return h.n > max;
}

export function resetRateLimits(): void {
  hits.clear();
}
