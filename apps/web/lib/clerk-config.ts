/**
 * Clerk settings shared by proxy.ts, the root layout and next.config.ts (CSP). Reads only the
 * publishable key, which is public by design.
 *
 * Frontend API proxy (`/__clerk`, same origin): Clerk supports it only on production instances
 * (`pk_live_`). pegafraude.vercel.app runs the Marketplace development instance (`pk_test_`), so
 * there the browser talks to the instance's own Frontend API host, which the CSP allows by name.
 */

export const CLERK_PROXY_PATH = '/__clerk';
export const SIGN_IN_URL = '/entrar';
export const SIGN_UP_URL = '/criar-conta';

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';

/** true when Clerk calls go through our own origin (production instance only). */
export const CLERK_PROXIED = publishableKey.startsWith('pk_live_');

/**
 * Frontend API host encoded in the publishable key (`pk_test_<base64("host$")>`), or '' when the
 * key is missing or malformed. Only used to name the host in the CSP.
 */
export function frontendApiHost(key: string = publishableKey): string {
  const m = /^pk_(?:test|live)_([A-Za-z0-9+/=_-]+)$/.exec(key);
  if (!m) return '';
  let decoded: string;
  try {
    decoded = Buffer.from(m[1]!, 'base64').toString('utf8');
  } catch {
    return '';
  }
  if (!decoded.endsWith('$')) return '';
  const host = decoded.slice(0, -1);
  return /^[a-z0-9.-]+$/i.test(host) ? host : '';
}
