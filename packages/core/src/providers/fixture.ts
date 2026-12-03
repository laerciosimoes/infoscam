import cnpjsFixture from '../../../../fixtures/world/cnpjs.json';
import domainsFixture from '../../../../fixtures/world/domains.json';
import type { CnpjInfo, DomainInfo, SituacaoCadastral, WorldProvider } from './types';

/**
 * Fictional-world provider backed by versioned fixtures. Ages are stored relative to "now"
 * (e.g. registered 4 days ago) so the demo world stays the same on any day; they are turned
 * into absolute dates with the provider clock.
 */

interface DomainFixture {
  registered_days_ago: number | null;
  cert_days_ago: number | null;
  dmarc: boolean | null;
}

interface CnpjFixture {
  razao_social: string;
  nome_fantasia: string | null;
  situacao: SituacaoCadastral;
  opened_days_ago: number;
  cnae: { codigo: string; descricao: string };
}

const DOMAINS = domainsFixture.domains as Record<string, DomainFixture>;
const CNPJS = cnpjsFixture.cnpjs as Record<string, CnpjFixture>;

export interface FixtureProviderOptions {
  /** Clock used to turn relative ages into dates. Default: real time. */
  now?: () => Date;
  /** Artificial latency in ms for every lookup (tests of the timeout path). */
  delayMs?: number;
  /** Make every lookup reject (tests of the error path). */
  fail?: boolean;
}

const DAY_MS = 86_400_000;
export const FONTE_DEMO = 'mundo de demonstração (dados fictícios)';

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new Error('aborted'));
      },
      { once: true },
    );
  });
}

export function createFixtureProvider(opts: FixtureProviderOptions = {}): WorldProvider {
  const clock = opts.now ?? (() => new Date());
  const ago = (days: number | null): string | null =>
    days === null ? null : new Date(clock().getTime() - days * DAY_MS).toISOString();

  async function settle(signal?: AbortSignal): Promise<void> {
    await wait(opts.delayMs ?? 0, signal);
    if (opts.fail) throw new Error('fixture provider failure');
  }

  return {
    async domainInfo(host, signal) {
      await settle(signal);
      const f = Object.hasOwn(DOMAINS, host) ? DOMAINS[host] : undefined;
      if (!f) return null;
      const info: DomainInfo = { registeredAt: ago(f.registered_days_ago), certIssuedAt: ago(f.cert_days_ago), dmarc: f.dmarc, fonte: FONTE_DEMO };
      return info;
    },
    async cnpjInfo(cnpj, signal) {
      await settle(signal);
      const f = Object.hasOwn(CNPJS, cnpj) ? CNPJS[cnpj] : undefined;
      if (!f) return null;
      const info: CnpjInfo = {
        cnpj,
        razaoSocial: f.razao_social,
        nomeFantasia: f.nome_fantasia,
        situacao: f.situacao,
        abertura: ago(f.opened_days_ago) ?? '',
        cnae: f.cnae,
        fonte: FONTE_DEMO,
      };
      return info;
    },
  };
}
