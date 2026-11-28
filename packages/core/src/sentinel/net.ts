/** Every client without a trusted IP header shares this one bucket. */
export const IP_DESCONHECIDO = 'desconhecido';

export interface IpTrust {
  /** Running on Vercel: the platform sets x-vercel-forwarded-for and x-real-ip itself. */
  vercel: boolean;
  /** PEGAFRAUDE_TRUST_PROXY=1: a reverse proxy we control sets x-forwarded-for. */
  trustProxy: boolean;
}

function firstHop(v: string | null | undefined): string | null {
  const first = v?.split(',')[0]?.trim();
  return first ? first.slice(0, 64) : null;
}

/**
 * Client IP from headers a trusted layer set. On Vercel: x-vercel-forwarded-for, then x-real-ip.
 * x-forwarded-for (first hop) only with trustProxy. Anything else is client-controlled, so the
 * request falls into the shared "desconhecido" bucket.
 */
export function clientIpFrom(get: (name: string) => string | null, trust: IpTrust): string {
  if (trust.vercel) {
    const ip = firstHop(get('x-vercel-forwarded-for')) ?? firstHop(get('x-real-ip'));
    if (ip) return ip;
  }
  if (trust.trustProxy) {
    const ip = firstHop(get('x-forwarded-for')) ?? firstHop(get('x-real-ip'));
    if (ip) return ip;
  }
  return IP_DESCONHECIDO;
}

/** The alert webhook URL, only when it is a plain https URL without credentials (Discord/Slack style). */
export function validWebhookUrl(raw: string | undefined | null): string | null {
  const v = raw?.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}
