/**
 * Access control & Demo RBAC:
 * - Demo mode (default): all demo pages and demo APIs work immediately in
 *   the browser without requiring login, external accounts or installation.
 * - Optional strict mode (INFOSCAM_REQUIRE_LOGIN=1 when Clerk is configured) or RBAC enforcement
 *   (x-infoscam-enforce-rbac / INFOSCAM_ENFORCE_RBAC=1) restricts operational/SOC routes by role.
 *
 * Matching is literal and case-sensitive on the raw pathname: no decoding, no normalization, no
 * case folding. Unusual paths (`//entrar`, `/%65ntrar`, `/API/registro`) never match allowlists.
 */

export interface RotaPublica {
  path: string;
  /** exact: only `path`; prefixo: `path` itself or `path/` followed by anything. */
  modo: 'exato' | 'prefixo';
}

/** Always public, even under strict login mode. */
export const ROTAS_PUBLICAS: readonly RotaPublica[] = [
  { path: '/', modo: 'exato' },
  { path: '/entrar', modo: 'prefixo' },
  { path: '/criar-conta', modo: 'prefixo' },
  { path: '/api/registro', modo: 'exato' },
  { path: '/api/demo', modo: 'exato' },
  { path: '/_next', modo: 'prefixo' },
  { path: '/lina', modo: 'prefixo' },
  { path: '/favicon.ico', modo: 'exato' },
  { path: '/robots.txt', modo: 'exato' },
];

/** Open demo routes (accessible with zero login or local setup). */
export const ROTAS_DEMO_ABERTAS: readonly RotaPublica[] = [
  ...ROTAS_PUBLICAS,
  { path: '/verificar', modo: 'exato' },
  { path: '/investigacao', modo: 'exato' },
  { path: '/carteira', modo: 'exato' },
  { path: '/oficial', modo: 'exato' },
  { path: '/comunicados', modo: 'exato' },
  { path: '/protocolo', modo: 'exato' },
  { path: '/assessor', modo: 'exato' },
  { path: '/sentinel', modo: 'exato' },
  { path: '/incidente', modo: 'exato' },
  { path: '/laboratorio', modo: 'exato' },
  { path: '/metricas', modo: 'exato' },
  { path: '/checklist', modo: 'exato' },
  { path: '/api/verificar', modo: 'exato' },
  { path: '/api/investigar', modo: 'exato' },
  { path: '/api/transacao/decodificar', modo: 'exato' },
  { path: '/api/sessao', modo: 'exato' },
  { path: '/api/sentinel/eventos', modo: 'exato' },
  { path: '/api/sentinel/simular', modo: 'exato' },
  { path: '/api/denunciar', modo: 'exato' },
  { path: '/api/laboratorio/executar', modo: 'exato' },
  { path: '/api/circuit-breaker', modo: 'exato' },
];

/** Fixed Clerk external ID of the shared demo user (when Clerk is enabled). */
export const DEMO_EXTERNAL_ID = 'infoscam-analista-demo';

export const DEMO_ROLE_COOKIE = 'infoscam_papel';
export const PAPEIS_DEMO = ['investidor', 'assessor', 'analista'] as const;
export type PapelDemo = (typeof PAPEIS_DEMO)[number];
export const PAPEL_PADRAO: PapelDemo = 'investidor';

export const ROTULO_PAPEL: Record<PapelDemo, string> = {
  investidor: 'Investidor',
  assessor: 'Assessor',
  analista: 'Analista SOC',
};

export function parsePapelDemo(bruto: string | null | undefined): PapelDemo {
  const v = (bruto ?? '').trim().toLowerCase();
  if (v === 'assessor' || v === 'analista' || v === 'investidor') return v;
  return PAPEL_PADRAO;
}

export type RecursoProtegido =
  | 'verificar'
  | 'carteira'
  | 'oficial'
  | 'comunicados'
  | 'protocolo'
  | 'denunciar'
  | 'laboratorio'
  | 'metricas'
  | 'checklist'
  | 'assessor'
  | 'investigacao'
  | 'sentinel'
  | 'incidente';

const PERMISSOES_POR_PAPEL: Record<PapelDemo, ReadonlySet<RecursoProtegido>> = {
  investidor: new Set([
    'verificar',
    'carteira',
    'oficial',
    'comunicados',
    'protocolo',
    'denunciar',
    'laboratorio',
    'metricas',
    'checklist',
  ]),
  assessor: new Set([
    'verificar',
    'carteira',
    'oficial',
    'comunicados',
    'protocolo',
    'denunciar',
    'laboratorio',
    'metricas',
    'checklist',
    'assessor',
  ]),
  analista: new Set([
    'verificar',
    'carteira',
    'oficial',
    'comunicados',
    'protocolo',
    'denunciar',
    'laboratorio',
    'metricas',
    'checklist',
    'assessor',
    'investigacao',
    'sentinel',
    'incidente',
  ]),
};

/** Checks whether `papel` is allowed to access `recurso` under RBAC enforcement. */
export function podeAcessar(papel: PapelDemo, recurso: RecursoProtegido): boolean {
  return PERMISSOES_POR_PAPEL[papel].has(recurso);
}

export const MSG_NAO_AUTENTICADO = 'entre na sua conta para usar o InfoScam';
export const MSG_ACESSO_NEGADO = 'perfil sem permissão para esta operação';

function matchLista(pathname: string, lista: readonly RotaPublica[]): boolean {
  if (!pathname.startsWith('/')) return false;
  if (pathname.split('/').some((seg) => seg === '.' || seg === '..')) return false;
  for (const r of lista) {
    if (pathname === r.path) return true;
    if (r.modo === 'prefixo' && pathname.startsWith(`${r.path}/`)) return true;
  }
  return false;
}

/** true when `pathname` is public even under strict login mode. */
export function isRotaPublica(pathname: string): boolean {
  return matchLista(pathname, ROTAS_PUBLICAS);
}

/** true when `pathname` is accessible in open demo mode (zero-login evaluation). */
export function isRotaDemoAberta(pathname: string): boolean {
  return matchLista(pathname, ROTAS_DEMO_ABERTAS);
}

export type DecisaoSemSessao = 'publica' | 'api401' | 'redirect';

/**
 * What the proxy does for a request without a Clerk session:
 * - In open demo mode (`modoEstrito = false`, default): all demo pages and demo APIs pass.
 * - In strict login mode (`modoEstrito = true`): only `ROTAS_PUBLICAS` pass; APIs return 401 JSON
 *   and pages redirect to sign-in.
 */
export function decisaoSemSessao(pathname: string, modoEstrito = false): DecisaoSemSessao {
  const aberta = modoEstrito ? isRotaPublica(pathname) : isRotaDemoAberta(pathname);
  if (aberta) return 'publica';
  const p = pathname.toLowerCase();
  return p === '/api' || p.startsWith('/api/') ? 'api401' : 'redirect';
}

/** Where the one-click demo lands when no (safe) return URL is given. */
export const DESTINO_DEMO_PADRAO = '/investigacao';
const MAX_DESTINO_CHARS = 512;

/**
 * Safe return target for the demo sign-in: a same-origin path or `padrao`.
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
