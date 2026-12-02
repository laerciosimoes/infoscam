import {
  DEMO_ROLE_COOKIE,
  MSG_ACESSO_NEGADO,
  parsePapelDemo,
  podeAcessar,
  type PapelDemo,
  type RecursoProtegido,
} from '@pegafraude/core/acesso';
import { observe } from './sentinel/limiter';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Reads a named cookie from the raw Cookie request header. */
export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Resolves the active demo role from cookie or explicit test header. */
export function demoRoleFromRequest(request: Request): PapelDemo {
  const fromHeader = request.headers.get('x-infoscam-papel');
  if (fromHeader) return parsePapelDemo(fromHeader);
  return parsePapelDemo(readCookie(request, DEMO_ROLE_COOKIE));
}

/**
 * Enforces RBAC when `INFOSCAM_ENFORCE_RBAC=1` or `x-infoscam-enforce-rbac: 1` is sent.
 * Open evaluation remains effortless by default (Edital 9.2-A(d)), while strict RBAC can
 * be exercised and audited end-to-end with Sentinel logging (`acesso_nao_autorizado`).
 */
export function checkRoleAccess(
  request: Request,
  recurso: RecursoProtegido,
  ipHash: string,
  rota: string,
): { papel: PapelDemo; denied: Response | null } {
  const papel = demoRoleFromRequest(request);
  const enforce =
    process.env.INFOSCAM_ENFORCE_RBAC === '1' || request.headers.get('x-infoscam-enforce-rbac') === '1';
  if (!enforce || podeAcessar(papel, recurso)) return { papel, denied: null };

  observe((s, now) => s.accessDenied(ipHash, rota, papel, recurso, now));
  return {
    papel,
    denied: Response.json({ erro: MSG_ACESSO_NEGADO, papel, recurso }, { status: 403, headers: NO_STORE }),
  };
}
