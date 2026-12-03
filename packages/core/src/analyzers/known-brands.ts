import { parse } from 'tldts';
import { editDistance, skeleton, toUnicodeLabel } from './domain';

/**
 * Real Brazilian brands that phishing imitates most often (banks, payment apps, exchanges and
 * government services). Unlike the signed registry, this list does not make anything OFICIAL:
 * it only lets the analyzer notice a link that poses as one of these brands on a domain that is
 * not theirs ("itau-regulariza.xyz", "nubank-desbloqueio.com").
 */
export interface KnownBrand {
  nome: string;
  /** Distinctive tokens compared with each label segment (lowercase, ASCII). */
  tokens: string[];
  /** Registrable domains the brand really uses. A host equal to one or under it is never flagged. */
  dominios: string[];
  /** The token is also a common word ("caixa"): match only next to a service word. */
  exigeServico?: true;
}

export const KNOWN_BRANDS: readonly KnownBrand[] = [
  { nome: 'Itaú', tokens: ['itau', 'itaucard', 'personnalite'], dominios: ['itau.com.br', 'itau.com', 'itaucard.com.br'] },
  { nome: 'Bradesco', tokens: ['bradesco'], dominios: ['bradesco.com.br', 'bradescoseguros.com.br', 'bradescocartoes.com.br'] },
  { nome: 'Nubank', tokens: ['nubank'], dominios: ['nubank.com.br', 'nu.com.br', 'nubank.com'] },
  { nome: 'Caixa', tokens: ['caixa', 'caixatem'], dominios: ['caixa.gov.br'], exigeServico: true },
  { nome: 'Banco do Brasil', tokens: ['bancodobrasil', 'bb'], dominios: ['bb.com.br'] },
  { nome: 'Santander', tokens: ['santander'], dominios: ['santander.com.br', 'santander.com'] },
  { nome: 'Banco Inter', tokens: ['bancointer'], dominios: ['bancointer.com.br', 'inter.co'] },
  { nome: 'C6 Bank', tokens: ['c6bank'], dominios: ['c6bank.com.br'] },
  { nome: 'PicPay', tokens: ['picpay'], dominios: ['picpay.com'] },
  { nome: 'Mercado Pago', tokens: ['mercadopago'], dominios: ['mercadopago.com.br', 'mercadopago.com'] },
  { nome: 'XP Investimentos', tokens: ['xpinvestimentos', 'xpi'], dominios: ['xpi.com.br', 'xpinvestimentos.com.br'] },
  { nome: 'BTG Pactual', tokens: ['btgpactual', 'btg'], dominios: ['btgpactual.com'] },
  { nome: 'B3', tokens: ['b3'], dominios: ['b3.com.br'] },
  { nome: 'Binance', tokens: ['binance'], dominios: ['binance.com'] },
  { nome: 'Mercado Bitcoin', tokens: ['mercadobitcoin'], dominios: ['mercadobitcoin.com.br'] },
  { nome: 'Sicoob', tokens: ['sicoob'], dominios: ['sicoob.com.br'] },
  { nome: 'Sicredi', tokens: ['sicredi'], dominios: ['sicredi.com.br'] },
  { nome: 'gov.br', tokens: ['govbr', 'receitafederal', 'fgts', 'inss'], dominios: ['gov.br'] },
  { nome: 'Correios', tokens: ['correios'], dominios: ['correios.com.br'] },
  { nome: 'Serasa', tokens: ['serasa'], dominios: ['serasa.com.br'] },
];

/** Words that, next to a brand, make a domain pose as its service ("itau-regulariza", "nubankpremio"). */
const SERVICE =
  /^(invest\w*|resgate|saque|suporte|pix|login|conta|carteira|token|banco|seguro|seguranca|atendimento|cliente|clientes|cadastro|atualiza\w*|regulariza\w*|desbloque\w*|bloque\w*|premio|premiado|bonus|cartao|cartoes|app|online|digital|acesso|gov|receita|pagamento|pagamentos|boleto|taxa|limite|credito|emprestimo|beneficio|restitui\w*|negocia\w*|divida|oferta|promo\w*|sorteio|liberacao|libera|valida\w*|verifica\w*|confirma\w*|sms|web|net|br|brasil|oficial|central)$/;

/** Short tokens (≤ 3 chars, e.g. "bb", "b3") match only as a whole segment next to a service word. */
const SHORT_TOKEN = 3;
/** Long tokens tolerate one typo ("bradesc0", "nubakn"). */
const TYPO_MIN_TOKEN = 6;

function isOfficial(host: string, b: KnownBrand): boolean {
  return b.dominios.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Label segments of the registrable domain, accent-free and skeletonized for comparison. */
function segments(host: string): { plain: string[]; sk: string[] } {
  const info = parse(host, { allowPrivateDomains: true });
  const label = (info.domainWithoutSuffix ?? host)
    .split('.')
    .map(toUnicodeLabel)
    .join('-')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  const plain = label.split(/[^a-z0-9Ѐ-ӿͰ-Ͽ]+/).filter(Boolean);
  return { plain, sk: plain.map(skeleton) };
}

function matchesBrand(b: KnownBrand, plain: string[], sk: string[]): boolean {
  const hasService = plain.some((p) => SERVICE.test(p));
  for (const tok of b.tokens) {
    const tsk = skeleton(tok);
    if (tok.length <= SHORT_TOKEN || (b.exigeServico && tok.length <= 5)) {
      if (plain.length > 1 && sk.includes(tsk) && hasService) return true;
      continue;
    }
    for (let i = 0; i < sk.length; i++) {
      const s = sk[i] ?? '';
      const p = plain[i] ?? '';
      // "itau", "1tau", "itaú" as a segment of its own.
      if (s === tsk) return true;
      // "bradesc0", "nubnak": one edit away from a long token.
      if (tok.length >= TYPO_MIN_TOKEN && editDistance(s, tsk) <= 1) return true;
      // Glued to a service word: "itauregulariza", "premionubank".
      if (s.startsWith(tsk) && SERVICE.test(p.slice(tok.length))) return true;
      if (s.endsWith(tsk) && SERVICE.test(p.slice(0, p.length - tok.length))) return true;
    }
  }
  return false;
}

/**
 * The known brand a registrable domain poses as, or null. The brand's own domains (and their
 * subdomains) never match; a domain that merely starts with a brand-like word ("caixadeferramentas")
 * does not match either.
 */
export function findKnownBrandImitation(host: string): { nome: string; oficial: string } | null {
  if (parse(host).isIp) return null;
  const { plain, sk } = segments(host);
  if (plain.length === 0) return null;
  for (const b of KNOWN_BRANDS) {
    if (isOfficial(host, b)) return null;
  }
  for (const b of KNOWN_BRANDS) {
    if (matchesBrand(b, plain, sk)) return { nome: b.nome, oficial: b.dominios[0] ?? '' };
  }
  return null;
}
