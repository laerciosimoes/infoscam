import type { CnpjInfo, DomainInfo, SituacaoCadastral, WorldProvider } from './types';

/**
 * Live facts about the real world, from public sources with no key:
 * - domain registration date: RDAP (registro.br for .br, rdap.org bootstrap for the rest);
 * - CNPJ data from the Receita Federal: BrasilAPI, with OpenCNPJ as a second source.
 * TLS issue date and DMARC are not looked up live (null = unknown, no signal).
 *
 * The input never chooses the server: hosts are validated against a strict pattern and go
 * only into the path of fixed URLs. Any failure, 404 or odd payload becomes null, which the
 * analyzers already treat as "não foi possível consultar". Answers are cached in memory.
 */

export interface LiveProviderOptions {
  fetch?: typeof fetch;
  /** Cache lifetime in ms. Default 6 h. */
  cacheTtlMs?: number;
  /** Max cached entries per kind. Default 500. */
  cacheMax?: number;
  now?: () => number;
  /** How long BrasilAPI gets alone before OpenCNPJ is asked too. Default 1 s. */
  hedgeMs?: number;
}

const HOST_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** Reserved names (RFC 2606/6761) and the demo world: never sent to a public service. */
const RESERVED_TLDS = new Set(['example', 'test', 'invalid', 'localhost', 'local', 'internal']);
const SITUACOES: readonly SituacaoCadastral[] = ['ATIVA', 'BAIXADA', 'INAPTA', 'SUSPENSA', 'NULA'];

export function rdapUrl(host: string): string | null {
  if (!HOST_RE.test(host)) return null;
  const tld = host.slice(host.lastIndexOf('.') + 1);
  if (RESERVED_TLDS.has(tld)) return null;
  const base = tld === 'br' ? 'https://rdap.registro.br/domain/' : 'https://rdap.org/domain/';
  return base + encodeURIComponent(host);
}

export function brasilApiUrl(cnpj: string): string | null {
  return /^\d{14}$/.test(cnpj) ? `https://brasilapi.com.br/api/cnpj/v1/${cnpj}` : null;
}

export function openCnpjUrl(cnpj: string): string | null {
  return /^\d{14}$/.test(cnpj) ? `https://api.opencnpj.org/${cnpj}` : null;
}

/** Some public APIs refuse the runtime's default User-Agent; this one names the app, nothing about the user. */
const USER_AGENT = 'InfoScam/1.0 (+https://infoscam.vercel.app)';

function isoOrNull(v: unknown): string | null {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null;
}

/** RDAP domain object → DomainInfo; null when no registration date can be read. */
export function parseRdap(body: unknown): DomainInfo | null {
  if (!body || typeof body !== 'object') return null;
  const events = (body as { events?: unknown }).events;
  if (!Array.isArray(events)) return null;
  const reg = events.find((e) => e && typeof e === 'object' && (e as { eventAction?: unknown }).eventAction === 'registration') as
    | { eventDate?: unknown }
    | undefined;
  const registeredAt = isoOrNull(reg?.eventDate);
  if (!registeredAt) return null;
  return { registeredAt, certIssuedAt: null, dmarc: null };
}

/** BrasilAPI /cnpj/v1 payload → CnpjInfo; null when a required field is missing. */
export function parseBrasilApi(cnpj: string, body: unknown): CnpjInfo | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const razao = typeof b.razao_social === 'string' ? b.razao_social.trim() : '';
  const sit = typeof b.descricao_situacao_cadastral === 'string' ? b.descricao_situacao_cadastral.trim().toUpperCase() : '';
  const situacao = SITUACOES.find((s) => s === sit);
  const abertura = typeof b.data_inicio_atividade === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.data_inicio_atividade) ? b.data_inicio_atividade : null;
  const cnaeNum = typeof b.cnae_fiscal === 'number' || typeof b.cnae_fiscal === 'string' ? String(b.cnae_fiscal).replace(/\D/g, '') : '';
  if (!razao || !situacao || !abertura || !cnaeNum) return null;
  const fantasia = typeof b.nome_fantasia === 'string' && b.nome_fantasia.trim() ? b.nome_fantasia.trim() : null;
  return {
    cnpj,
    razaoSocial: razao,
    nomeFantasia: fantasia,
    situacao,
    abertura: `${abertura}T00:00:00.000Z`,
    cnae: { codigo: cnaeNum.padStart(7, '0'), descricao: typeof b.cnae_fiscal_descricao === 'string' ? b.cnae_fiscal_descricao : '' },
  };
}

/** OpenCNPJ payload → CnpjInfo; null when a required field is missing. */
export function parseOpenCnpj(cnpj: string, body: unknown): CnpjInfo | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const cnaes = Array.isArray(b.cnaes) ? (b.cnaes as { codigo?: unknown; descricao?: unknown; is_principal?: unknown }[]) : [];
  const principal = cnaes.find((c) => c && c.is_principal === true);
  return parseBrasilApi(cnpj, {
    razao_social: b.razao_social,
    nome_fantasia: b.nome_fantasia,
    descricao_situacao_cadastral: b.situacao_cadastral,
    data_inicio_atividade: b.data_inicio_atividade,
    cnae_fiscal: b.cnae_principal,
    cnae_fiscal_descricao: typeof principal?.descricao === 'string' ? principal.descricao : '',
  });
}

const withFonte = (info: CnpjInfo | null, fonte: string): CnpjInfo | null => (info ? { ...info, fonte } : null);

/** First answer that carries data; when none does, null (notFound if any source said 404). */
function firstValid(ps: Promise<{ info: CnpjInfo | null; status: number }>[]): Promise<{ info: CnpjInfo | null; notFound: boolean }> {
  return new Promise((resolve) => {
    let pending = ps.length;
    let notFound = false;
    for (const p of ps) {
      void p.then((a) => {
        if (a.info) return resolve({ info: a.info, notFound: false });
        if (a.status === 404) notFound = true;
        if (--pending === 0) resolve({ info: null, notFound });
      });
    }
  });
}

class TtlCache<T> {
  private readonly m = new Map<string, { at: number; v: T }>();
  constructor(
    private readonly ttl: number,
    private readonly max: number,
    private readonly now: () => number,
  ) {}
  get(k: string): { v: T } | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (this.now() - e.at > this.ttl) {
      this.m.delete(k);
      return undefined;
    }
    return { v: e.v };
  }
  set(k: string, v: T): void {
    if (this.m.size >= this.max) {
      const oldest = this.m.keys().next().value;
      if (oldest !== undefined) this.m.delete(oldest);
    }
    this.m.set(k, { at: this.now(), v });
  }
}

export function createLiveProvider(opts: LiveProviderOptions = {}): WorldProvider {
  const doFetch = opts.fetch ?? globalThis.fetch;
  const now = opts.now ?? Date.now;
  const ttl = opts.cacheTtlMs ?? 6 * 3_600_000;
  const max = opts.cacheMax ?? 500;
  const domains = new TtlCache<DomainInfo | null>(ttl, max, now);
  const cnpjs = new TtlCache<CnpjInfo | null>(ttl, max, now);
  const hedgeMs = opts.hedgeMs ?? 1000;

  async function getJson(url: string, signal?: AbortSignal): Promise<{ status: number; body: unknown }> {
    const res = await doFetch(url, { signal, headers: { accept: 'application/rdap+json, application/json', 'user-agent': USER_AGENT }, redirect: 'follow' });
    if (!res.ok) return { status: res.status, body: null };
    return { status: res.status, body: await res.json() };
  }

  return {
    async domainInfo(host, signal) {
      const url = rdapUrl(host);
      if (!url) return null;
      const hit = domains.get(host);
      if (hit) return hit.v;
      const { status, body } = await getJson(url, signal);
      const parsed = parseRdap(body);
      const info = parsed && { ...parsed, fonte: host.endsWith('.br') ? 'RDAP do registro.br' : 'RDAP (rdap.org)' };
      // Cache definite answers only (found, or 404 = not registered); transient errors retry next time.
      if (info || status === 404) domains.set(host, info);
      return info;
    },
    async cnpjInfo(cnpj, signal) {
      const url = brasilApiUrl(cnpj);
      const url2 = openCnpjUrl(cnpj);
      if (!url || !url2) return null;
      const hit = cnpjs.get(cnpj);
      if (hit) return hit.v;
      // BrasilAPI first. If it fails, refuses (429) or is still silent after hedgeMs, OpenCNPJ is
      // asked too and the first valid answer wins: a slow first source no longer eats the whole budget.
      type Answer = { info: CnpjInfo | null; status: number };
      const ask = (u: string, parse: (c: string, b: unknown) => CnpjInfo | null, fonte: string): Promise<Answer> =>
        getJson(u, signal).then(
          (r) => ({ info: withFonte(parse(cnpj, r.body), fonte), status: r.status }),
          () => ({ info: null, status: 0 }),
        );
      const first = ask(url, parseBrasilApi, 'Receita Federal via BrasilAPI');
      let timer: ReturnType<typeof setTimeout> | undefined;
      const early = await Promise.race([first, new Promise<null>((r) => (timer = setTimeout(() => r(null), hedgeMs)))]);
      clearTimeout(timer);
      let info: CnpjInfo | null;
      let notFound: boolean;
      if (early && (early.info || early.status === 404)) {
        info = early.info;
        notFound = early.status === 404;
      } else {
        const second = ask(url2, parseOpenCnpj, 'Receita Federal via OpenCNPJ');
        const answers = await firstValid([first, second]);
        info = answers.info;
        notFound = answers.notFound;
      }
      if (info || notFound) cnpjs.set(cnpj, info);
      return info;
    },
  };
}

/**
 * Asks `primary` first (the fictional demo world) and, when it does not know the entity,
 * `fallback` (the real world). A primary failure is not hidden behind the fallback.
 */
export function createLayeredProvider(primary: WorldProvider, fallback: WorldProvider): WorldProvider {
  return {
    async domainInfo(host, signal) {
      return (await primary.domainInfo(host, signal)) ?? fallback.domainInfo(host, signal);
    },
    async cnpjInfo(cnpj, signal) {
      return (await primary.cnpjInfo(cnpj, signal)) ?? fallback.cnpjInfo(cnpj, signal);
    },
  };
}
