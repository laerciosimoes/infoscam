import { createHash, createHmac, randomBytes } from 'node:crypto';
import { clientIpFrom } from '@pegafraude/core';
import { getSessionSecret } from '@/lib/session';

export { IP_DESCONHECIDO } from '@pegafraude/core';

/** Client IP from platform-set headers (see clientIpFrom). Never logged as is. */
export function clientIp(headers: Headers): string {
  return clientIpFrom((n) => headers.get(n), {
    vercel: process.env.VERCEL === '1',
    trustProxy: (process.env.INFOSCAM_TRUST_PROXY ?? process.env.PEGAFRAUDE_TRUST_PROXY) === '1',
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

function hashKey(): Uint8Array {
  const salt = process.env.INFOSCAM_SENTINEL_SALT ?? process.env.PEGAFRAUDE_SENTINEL_SALT;
  if (salt && salt.length >= MIN_SALT_CHARS) return Buffer.from(salt, 'utf8');
  if (salt) warnOnce('warn', `INFOSCAM_SENTINEL_SALT is shorter than ${MIN_SALT_CHARS} characters and was ignored`);
  const secret = getSessionSecret();
  if (secret) return secret;
  if (cachedKey) return cachedKey;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (upstashToken) {
    warnOnce('error', 'no INFOSCAM_SENTINEL_SALT or session secret: IP hashes use a key derived from the Upstash token');
    cachedKey = createHash('sha256').update(`is-sentinel-ipkey:v1:${upstashToken}`).digest();
  } else {
    warnOnce('warn', 'no INFOSCAM_SENTINEL_SALT or session secret: IP hashes use a per-instance random key');
    cachedKey = randomBytes(32);
  }
  return cachedKey;
}

/** HMAC-SHA256(key, ip), first 16 hex chars. The raw IP never leaves this function. */
export function hashIp(ip: string): string {
  return createHmac('sha256', hashKey()).update(`is-sentinel:v1:${ip}`).digest('hex').slice(0, 16);
}

export function requestIpHash(request: Request): string {
  return hashIp(clientIp(request.headers));
}
