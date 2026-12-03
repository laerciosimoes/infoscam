/**
 * External facts about the world (domain registration, TLS, DNS, Receita Federal data).
 * The MVP uses a fictional fixture implementation; live RDAP/BrasilAPI providers come later.
 * Every method may be slow or fail: callers wrap them with timeouts and treat null as "unknown".
 */

export interface DomainInfo {
  /** ISO date of registration (RDAP "registration" event). */
  registeredAt: string | null;
  /** ISO date the current TLS certificate was issued. */
  certIssuedAt: string | null;
  /** Whether a DMARC policy is published; null when unknown. */
  dmarc: boolean | null;
  /** Who answered (shown to the user), e.g. "RDAP do registro.br" or "mundo de demonstração". */
  fonte?: string;
}

export type SituacaoCadastral = 'ATIVA' | 'BAIXADA' | 'INAPTA' | 'SUSPENSA' | 'NULA';

export interface CnpjInfo {
  /** 14 normalized chars. */
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  situacao: SituacaoCadastral;
  /** ISO date the company was opened. */
  abertura: string;
  cnae: { codigo: string; descricao: string };
  /** Who answered (shown to the user), e.g. "Receita Federal via BrasilAPI". */
  fonte?: string;
}

export interface WorldProvider {
  /** Facts about a registrable domain (punycode, lowercase). null = entity unknown to the source. */
  domainInfo(host: string, signal?: AbortSignal): Promise<DomainInfo | null>;
  /** Cadastral data for a normalized CNPJ. null = entity unknown to the source. */
  cnpjInfo(cnpj: string, signal?: AbortSignal): Promise<CnpjInfo | null>;
}
