import { createHash, createHmac, randomBytes } from 'node:crypto';
import { clientIpFrom } from '@pegafraude/core';
import { getSessionSecret } from '@/lib/session';

export { IP_DESCONHECIDO } from '@pegafraude/core';

/** Client IP from platform-set headers (see clientIpFrom). Never logged as is. */
export function clientIp(headers: Headers): string {
  return clientIpFrom((n) => headers.get(n), {
    vercel: process.env.VERCEL === '1',
    trustProxy: process.env.PEGAFRAUDE_TRUST_PROXY === '1',
  });
}

const MIN_SALT_CHARS = 16;
let cachedKey: Uint8Array | null = null;
let warned = false;

function warnOnce(level: 'warn' | 'error', msg: string): void {
  if (warned) return;
  warned = true;
  console[level](`[sentinel] ${msg}`);
}

/**
 * HMAC key for IP hashes, in order: PEGAFRAUDE_SENTINEL_SALT (≥ 16 chars), the session secret,
 * a key derived from the Upstash token (stable across instances that share the limiter), or a
 * random per-process key (hashes then only correlate within one instance; still never raw IPs).
 */
function hashKey(): Uint8Array {
  const salt = process.env.PEGAFRAUDE_SENTINEL_SALT;
  if (salt && salt.length >= MIN_SALT_CHARS) return Buffer.from(salt, 'utf8');
  if (salt) warnOnce('warn', `PEGAFRAUDE_SENTINEL_SALT is shorter than ${MIN_SALT_CHARS} characters and was ignored`);
  const secret = getSessionSecret();
  if (secret) return secret;
  if (cachedKey) return cachedKey;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (upstashToken) {
    warnOnce('error', 'no PEGAFRAUDE_SENTINEL_SALT or session secret: IP hashes use a key derived from the Upstash token; set PEGAFRAUDE_SENTINEL_SALT');
    cachedKey = createHash('sha256').update(`pf-sentinel-ipkey:v1:${upstashToken}`).digest();
  } else {
    warnOnce('warn', 'no PEGAFRAUDE_SENTINEL_SALT or session secret: IP hashes use a per-instance random key');
    cachedKey = randomBytes(32);
  }
  return cachedKey;
}

/** HMAC-SHA256(key, ip), first 16 hex chars. The raw IP never leaves this function. */
export function hashIp(ip: string): string {
  return createHmac('sha256', hashKey()).update(`pf-sentinel:v1:${ip}`).digest('hex').slice(0, 16);
}

export function requestIpHash(request: Request): string {
  return hashIp(clientIp(request.headers));
}
