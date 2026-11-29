import { FixedWindowCounter, type LimitDecision, type RateLimitStore } from '@pegafraude/core';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

/**
 * Rate-limit store behind one interface (RateLimitStore, from core): Upstash Redis when its REST
 * URL and token are set (UPSTASH_REDIS_REST_* or the Vercel KV_REST_API_* names), in-memory
 * otherwise. If Upstash fails, the limiter falls back to the in-memory counter (getFallbackStore).
 */
export class StoreTimeoutError extends Error {
  constructor() {
    super('store timeout');
    this.name = 'StoreTimeoutError';
  }
}

class MemoryStore implements RateLimitStore {
  readonly kind = 'memoria' as const;
  private readonly counter = new FixedWindowCounter();

  async hit(key: string, limit: number, windowMs: number): Promise<LimitDecision> {
    return this.counter.hit(key, limit, windowMs, Date.now());
  }

  async undo(key: string, windowMs: number): Promise<void> {
    this.counter.undo(key, windowMs, Date.now());
  }
}

class UpstashStore implements RateLimitStore {
  readonly kind = 'upstash' as const;
  private readonly limiters = new Map<string, Ratelimit>();

  constructor(private readonly redis: Redis) {}

  private limiter(limit: number, windowMs: number): Ratelimit {
    const id = `${limit}/${windowMs}`;
    let rl = this.limiters.get(id);
    if (!rl) {
      rl = new Ratelimit({
        redis: this.redis,
        limiter: Ratelimit.slidingWindow(limit, `${windowMs} ms`),
        prefix: 'pf:rl',
        // Short timeout: a slow store must not slow the site down (it fails open below).
        timeout: 1000,
        analytics: false,
      });
      this.limiters.set(id, rl);
    }
    return rl;
  }

  async hit(key: string, limit: number, windowMs: number): Promise<LimitDecision> {
    const r = await this.limiter(limit, windowMs).limit(key);
    // @upstash/ratelimit lets the request through on timeout; surface it so it gets logged.
    if (r.reason === 'timeout') throw new StoreTimeoutError();
    return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset };
  }
}

function upstashEnv(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

let redis: Redis | null | undefined;

/**
 * The one Upstash client (rate limits and the shared Sentinel log), or null when Upstash is not
 * configured or its settings are invalid.
 */
export function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const env = upstashEnv();
  redis = null;
  if (env) {
    try {
      redis = new Redis({ url: env.url, token: env.token, retry: { retries: 1 }, enableTelemetry: false });
    } catch (err) {
      console.error('[sentinel] Upstash misconfigured, using the in-memory store', err instanceof Error ? err.message : err);
    }
  }
  return redis;
}

let store: RateLimitStore | null = null;
let fallback: MemoryStore | null = null;

/** In-memory counters used when the primary store errors (and as the primary without Upstash). */
export function getFallbackStore(): RateLimitStore {
  fallback ??= new MemoryStore();
  return fallback;
}

export function getStore(): RateLimitStore {
  if (store) return store;
  const r = getRedis();
  if (r) {
    store = new UpstashStore(r);
    return store;
  }
  if (process.env.VERCEL === '1') {
    console.warn('[sentinel] Upstash not configured on Vercel: rate limits are per serverless instance (in-memory)');
  }
  store = getFallbackStore();
  return store;
}
