import { parse } from 'tldts';
import { normalizeLinkHost } from '../detect/normalize';
import type { RegistryPayload } from '../registry/types';

/** What the analyzers compare against. Derived only from a verified registry. */
export interface Brand {
  /** Name for Lina sentences, e.g. "Aurora Investimentos". Empty when there is no trusted registry. */
  displayName: string;
  /** normalizeCompanyName(company.name), e.g. "AURORA INVESTIMENTOS". */
  normalizedName: string;
  /** Distinctive lowercase tokens of the brand (generic words removed), e.g. ["aurora"]. */
  tokens: string[];
  /** Official registrable domains and their label without the public suffix. */
  domains: { domain: string; label: string }[];
}

export const NO_BRAND: Brand = { displayName: '', normalizedName: '', tokens: [], domains: [] };

const CORPORATE_SUFFIXES = /\b(S\s?A|LTDA|ME|EPP|EIRELI|MEI|SLU|CIA)\b/g;
const GENERIC_WORDS = new Set([
  'investimentos', 'investimento', 'invest', 'banco', 'capital', 'gestao', 'gestora', 'financeira',
  'corretora', 'asset', 'holding', 'participacoes', 'servicos', 'digital', 'pagamentos', 'de', 'do', 'da',
  'dos', 'das', 'e', 'ri',
]);

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

/** "Aurora Investimentos S.A. (fictícia)" → "AURORA INVESTIMENTOS". */
export function normalizeCompanyName(name: string): string {
  return stripAccents(name)
    .replace(/\([^)]*\)/g, ' ')
    .toUpperCase()
    .replace(/[.\-/&,]/g, (c) => (c === '.' ? '' : ' '))
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(CORPORATE_SUFFIXES, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Same company name, allowing the 25-char truncation used by Pix merchant names. */
export function namesMatch(candidate: string, brand: Brand): boolean {
  if (!brand.normalizedName) return false;
  const c = normalizeCompanyName(candidate);
  if (!c) return false;
  if (c === brand.normalizedName) return true;
  return c.length >= 10 && brand.normalizedName.startsWith(c);
}

export function deriveBrand(reg: RegistryPayload | null): Brand {
  if (!reg) return NO_BRAND;
  const normalizedName = normalizeCompanyName(reg.company.name);
  const displayName = reg.company.name.replace(/\([^)]*\)/g, '').replace(/\bS\.?\s?A\.?(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
  const tokens = [
    ...new Set(
      stripAccents(normalizedName.toLowerCase())
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !GENERIC_WORDS.has(t)),
    ),
  ];
  const domains: Brand['domains'] = [];
  for (const d of reg.domains) {
    const domain = normalizeLinkHost(d);
    if (!domain) continue;
    const label = parse(domain, { allowPrivateDomains: true }).domainWithoutSuffix ?? domain;
    domains.push({ domain, label });
  }
  return { displayName, normalizedName, tokens, domains };
}

/** Whether the text names the brand: its normalized name or a distinctive token as a whole word. */
export function mentionsBrand(text: string, brand: Brand): boolean {
  if (!brand.normalizedName) return false;
  const t = ` ${normalizeCompanyName(text)} `;
  if (t.includes(` ${brand.normalizedName} `)) return true;
  return brand.tokens.some((tok) => t.includes(` ${tok.toUpperCase()} `));
}
