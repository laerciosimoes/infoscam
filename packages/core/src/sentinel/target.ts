/**
 * Load-test target guard: only localhost or this project's own Vercel deployments
 * (infoscam.vercel.app / pegafraude.vercel.app and their previews), plus exact
 * hosts listed in INFOSCAM_CARGA_HOSTS / PEGAFRAUDE_CARGA_HOSTS (comma-separated).
 */
export type TargetCheck = { ok: true; url: URL } | { ok: false; motivo: string };

const LOCAL = new Set(['localhost', '127.0.0.1']);
const PRODUCOES = new Set(['infoscam.vercel.app', 'pegafraude.vercel.app']);
const PREVIEW_SUFIXO = '-laerciosimoes-projects.vercel.app';

function isOwnPreview(host: string): boolean {
  if (!host.endsWith(PREVIEW_SUFIXO)) return false;
  const prefix = host.startsWith('infoscam-') ? 'infoscam-' : host.startsWith('pegafraude-') ? 'pegafraude-' : null;
  if (!prefix) return false;
  const meio = host.slice(prefix.length, host.length - PREVIEW_SUFIXO.length);
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meio);
}

export function parseExtraHosts(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function checkLoadTarget(raw: string, extraHosts: ReadonlySet<string> = new Set()): TargetCheck {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, motivo: `endereço inválido: "${raw}"` };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, motivo: 'use http:// ou https://' };
  if (url.username || url.password) return { ok: false, motivo: 'o endereço não pode ter usuário ou senha' };
  const host = url.hostname.toLowerCase();
  if (LOCAL.has(host)) return { ok: true, url };
  if (extraHosts.has(host)) return { ok: true, url };
  const own = PRODUCOES.has(host) || isOwnPreview(host);
  if (own && url.protocol === 'https:' && (url.port === '' || url.port === '443')) return { ok: true, url };
  return {
    ok: false,
    motivo:
      `"${host}" não é localhost nem um deploy deste projeto (infoscam.vercel.app / pegafraude.vercel.app). ` +
      'Testes de carga só são permitidos em ambientes controlados da própria aplicação: executar carga contra serviços de terceiros sem autorização não é permitido. ' +
      'Outro host próprio: adicione-o exatamente em INFOSCAM_CARGA_HOSTS.',
  };
}
