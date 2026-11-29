/**
 * Access control: which paths are open without a session. Everything else requires a Clerk session
 * (apps/web/proxy.ts). Dependency-free so the proxy can import it as @pegafraude/core/acesso.
 *
 * Matching is literal and case-sensitive on the raw pathname: no decoding, no normalization, no
 * case folding. Anything unusual (`//entrar`, `/%65ntrar`, `/API/registro`) is therefore *not*
 * public, so the proxy fails closed.
 */

export interface RotaPublica {
  path: string;
  /** exact: only `path`; prefixo: `path` itself or `path/` followed by anything. */
  modo: 'exato' | 'prefixo';
}

export const ROTAS_PUBLICAS: readonly RotaPublica[] = [
  { path: '/', modo: 'exato' },
  { path: '/entrar', modo: 'prefixo' },
  { path: '/criar-conta', modo: 'prefixo' },
  { path: '/api/registro', modo: 'exato' },
  // One-click demo sign-in: mints a short-lived Clerk sign-in token (apps/web/app/api/demo/route.ts).
  { path: '/api/demo', modo: 'exato' },
  // Next internals and static assets (most are already outside the proxy matcher).
  { path: '/_next', modo: 'prefixo' },
  { path: '/lina', modo: 'prefixo' },
  { path: '/favicon.ico', modo: 'exato' },
  { path: '/robots.txt', modo: 'exato' },
];

/** Fixed Clerk external ID of the shared demo user (created by GET /api/demo). */
export const DEMO_EXTERNAL_ID = 'pegafraude-analista-demo';

export const MSG_NAO_AUTENTICADO = 'entre na sua conta para usar o PegaFraude';

/** true when `pathname` can be served without a session. */
export function isRotaPublica(pathname: string): boolean {
  for (const r of ROTAS_PUBLICAS) {
    if (pathname === r.path) return true;
    if (r.modo === 'prefixo' && pathname.startsWith(`${r.path}/`)) return true;
  }
  return false;
}

export type DecisaoSemSessao = 'publica' | 'api401' | 'redirect';

/**
 * What the proxy does for a request without a session: serve it (public route), answer 401 JSON
 * (anything that looks like an API call, case-insensitive) or redirect to sign-in (pages).
 */
export function decisaoSemSessao(pathname: string): DecisaoSemSessao {
  if (isRotaPublica(pathname)) return 'publica';
  const p = pathname.toLowerCase();
  return p === '/api' || p.startsWith('/api/') ? 'api401' : 'redirect';
}

/** Where the one-click demo lands when no (safe) return URL is given. */
export const DESTINO_DEMO_PADRAO = '/investigacao';
const MAX_DESTINO_CHARS = 512;

/**
 * Safe return target for the demo sign-in: a same-origin path or `padrao`.
 *
 * Accepted: a path starting with a single `/` (`/verificar?c=X`), or an absolute http(s) URL whose
 * origin equals `origem` (reduced to its path, query and hash). Rejected, so `padrao` is returned:
 * other origins, protocol-relative `//host`, backslashes (`/\host`), control characters or
 * whitespace, any scheme other than http(s), API routes (a redirect loop) and anything over 512
 * characters.
 */
export function destinoSeguro(bruto: string | null | undefined, origem?: string, padrao: string = DESTINO_DEMO_PADRAO): string {
  if (typeof bruto !== 'string' || bruto.length === 0 || bruto.length > MAX_DESTINO_CHARS) return padrao;
  if (/[\\\s\u0000-\u001f\u007f]/.test(bruto)) return padrao;
  let caminho: string;
  if (bruto.startsWith('/')) {
    if (bruto.startsWith('//')) return padrao;
    caminho = bruto;
  } else {
    if (!origem) return padrao;
    let url: URL;
    let base: URL;
    try {
      url = new URL(bruto);
      base = new URL(origem);
    } catch {
      return padrao;
    }
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.origin !== base.origin) return padrao;
    caminho = `${url.pathname}${url.search}${url.hash}`;
  }
  // Re-parse against a dummy origin: the result must stay on that origin and keep a single leading slash.
  let final: URL;
  try {
    final = new URL(caminho, 'https://destino.invalid');
  } catch {
    return padrao;
  }
  if (final.origin !== 'https://destino.invalid') return padrao;
  const saida = `${final.pathname}${final.search}${final.hash}`;
  if (saida.startsWith('//')) return padrao;
  const p = final.pathname.toLowerCase();
  if (p === '/api' || p.startsWith('/api/')) return padrao;
  return saida;
}
