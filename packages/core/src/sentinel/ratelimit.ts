/** Rate-limit decision shared by every store. */
export interface LimitDecision {
  success: boolean;
  limit: number;
  remaining: number;
  /** Epoch ms when the current window resets. */
  reset: number;
}

/**
 * In-memory fixed-window counter (pure, clock injected). Used when Upstash is not configured,
 * and per serverless instance only. The number of keys is bounded: when full, expired windows
 * are dropped first and then the oldest keys.
 */
export class FixedWindowCounter {
  private readonly map = new Map<string, { start: number; count: number }>();

  constructor(private readonly maxKeys = 10_000) {}

  hit(key: string, limit: number, windowMs: number, nowMs: number): LimitDecision {
    const start = Math.floor(nowMs / windowMs) * windowMs;
    let w = this.map.get(key);
    if (!w || w.start !== start) {
      if (w) this.map.delete(key); // re-insert so Map order tracks the most recent window
      else this.makeRoom(nowMs, windowMs);
      w = { start, count: 0 };
      this.map.set(key, w);
    }
    const reset = start + windowMs;
    if (w.count >= limit) return { success: false, limit, remaining: 0, reset };
    w.count++;
    return { success: true, limit, remaining: limit - w.count, reset };
  }

  /** Gives back one hit of the current window (a request refused later by another limit). */
  undo(key: string, windowMs: number, nowMs: number): void {
    const w = this.map.get(key);
    if (w && w.start === Math.floor(nowMs / windowMs) * windowMs && w.count > 0) w.count--;
  }

  private makeRoom(nowMs: number, windowMs: number): void {
    if (this.map.size < this.maxKeys) return;
    for (const [k, v] of this.map) if (v.start + windowMs <= nowMs) this.map.delete(k);
    while (this.map.size >= this.maxKeys) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }
}

/** Seconds for the Retry-After header (at least 1). */
export function retryAfterSeconds(reset: number, nowMs: number): number {
  return Math.max(1, Math.ceil((reset - nowMs) / 1000));
}

/** Where counters live. `hit` may throw (network, timeout). */
export interface RateLimitStore {
  readonly kind: 'upstash' | 'memoria';
  hit(key: string, limit: number, windowMs: number): Promise<LimitDecision>;
  /** Optional: refund one hit (best effort; Upstash's sliding window cannot, so it omits it). */
  undo?(key: string, windowMs: number): Promise<void>;
}

export interface LimitCheck {
  rota: string;
  ipHash: string;
  porIp: number;
  global: number;
  windowMs: number;
}

export interface LimitOutcome {
  allowed: boolean;
  /** Seconds, set when refused. */
  retryAfter?: number;
  /** What refused the request, when refused. */
  escopo?: 'ip' | 'global';
  /** The primary store failed; the decision came from the fallback store (or, if none, fail-open). */
  storeFailed?: string;
  /** The raw store error, for the server console only. */
  error?: unknown;
}

async function decide(store: RateLimitStore, c: LimitCheck, nowMs: () => number): Promise<LimitOutcome> {
  const ipKey = `${c.rota}:ip:${c.ipHash}`;
  const ip = await store.hit(ipKey, c.porIp, c.windowMs);
  if (!ip.success) return { allowed: false, escopo: 'ip', retryAfter: retryAfterSeconds(ip.reset, nowMs()) };
  const g = await store.hit(`${c.rota}:global`, c.global, c.windowMs);
  if (!g.success) {
    // Refused globally: the client's own slot is given back where the store allows it.
    await store.undo?.(ipKey, c.windowMs).catch(() => {});
    return { allowed: false, escopo: 'global', retryAfter: retryAfterSeconds(g.reset, nowMs()) };
  }
  return { allowed: true };
}

/**
 * Per-IP limit first (a client refused per IP does not consume the route's global budget), then
 * the global per-route cap. The global cap protects the service as a whole: under a distributed
 * attack it can answer 429 to everyone on that route until the minute resets.
 * If the primary store fails, the decision falls back to `fallback` (in-memory, per instance);
 * with no fallback, or if it fails too, the request is allowed (availability first; verdicts
 * never depend on the store, they stay fail-closed on their own).
 */
export async function applyLimits(
  store: RateLimitStore,
  c: LimitCheck,
  nowMs: () => number = Date.now,
  fallback?: RateLimitStore,
): Promise<LimitOutcome> {
  try {
    return await decide(store, c, nowMs);
  } catch (err) {
    // Never copy the store's error text into an event: it could carry hostnames or tokens.
    const timeout = err instanceof Error && /timeout/i.test(`${err.name} ${err.message}`);
    const storeFailed = timeout ? 'tempo esgotado no armazenamento' : 'erro no armazenamento';
    if (fallback && fallback !== store) {
      try {
        return { ...(await decide(fallback, c, nowMs)), storeFailed, error: err };
      } catch {
        // fall through to fail-open
      }
    }
    return { allowed: true, storeFailed, error: err };
  }
}
