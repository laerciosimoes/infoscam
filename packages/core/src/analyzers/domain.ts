import { parse } from 'tldts';
import type { DomainInfo } from '../providers/types';
import type { Brand } from './brand';
import { findKnownBrandImitation } from './known-brands';
import { daysSince, makeSignal, plural, type Signal } from './signal';

export const DOMAIN_NEW_DAYS = 30;
export const CERT_NEW_DAYS = 15;
const MAX_TYPO_DISTANCE = 2;
const MIN_LABEL_FOR_TYPO = 5;

/** TLDs heavily used for throwaway phishing domains. */
export const UNUSUAL_TLDS = new Set([
  'xyz', 'top', 'click', 'link', 'zip', 'mov', 'icu', 'buzz', 'cfd', 'sbs', 'lol', 'rest', 'tk', 'ml', 'ga',
  'cf', 'gq', 'live', 'online', 'site', 'support', 'monster', 'quest',
]);

// ---------------------------------------------------------------------------
// Punycode (RFC 3492) decoding, so "xn--..." labels can be compared visually.

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;

function adapt(delta: number, numPoints: number, first: boolean): number {
  let d = first ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

function digitOf(cp: number): number {
  if (cp >= 48 && cp <= 57) return cp - 22;
  if (cp >= 65 && cp <= 90) return cp - 65;
  if (cp >= 97 && cp <= 122) return cp - 97;
  return BASE;
}

/** Decodes one punycode label body (without "xn--"). Returns null if malformed. */
export function decodePunycode(input: string): string | null {
  const out: number[] = [];
  let n = 128;
  let i = 0;
  let bias = 72;
  const delim = input.lastIndexOf('-');
  const b = Math.max(0, delim);
  for (let j = 0; j < b; j++) {
    const cp = input.charCodeAt(j);
    if (cp >= 0x80) return null;
    out.push(cp);
  }
  for (let idx = delim >= 0 ? delim + 1 : 0; idx < input.length; ) {
    const oldi = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (idx >= input.length) return null;
      const digit = digitOf(input.charCodeAt(idx++));
      if (digit >= BASE) return null;
      i += digit * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (digit < t) break;
      w *= BASE - t;
      if (w > 0x7fffffff) return null;
    }
    const len = out.length + 1;
    bias = adapt(i - oldi, len, oldi === 0);
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** "xn--urora-...-pop" → "аurora-..." ; ASCII labels pass through. */
export function toUnicodeLabel(label: string): string {
  if (!label.startsWith('xn--')) return label;
  return decodePunycode(label.slice(4)) ?? label;
}

// ---------------------------------------------------------------------------
// Visual skeleton: maps confusable characters to one representative so that
// "аurora" (Cyrillic а), "aurora-investirnentos" (rn for m) and "0" for "o" collide.

const CONFUSABLES: Record<string, string> = {
  // Cyrillic
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'l', ї: 'l', ј: 'j', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w', ӏ: 'l', һ: 'h', ү: 'y', ɡ: 'g',
  // Greek
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'l', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
  // Latin lookalikes
  ı: 'l', ł: 'l', ɩ: 'l', ǀ: 'l', ß: 'b', ø: 'o', đ: 'd',
  // ASCII digit/letter swaps
  '0': 'o', '1': 'l', i: 'l', '3': 'e', '5': 's', '@': 'a',
};

export function skeleton(label: string): string {
  const base = label.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  let s = '';
  for (const ch of base) s += CONFUSABLES[ch] ?? ch;
  return s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/_/g, '-');
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur.push(Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost));
    }
    prev = cur;
  }
  return prev[B.length] ?? 0;
}

/** Words that, next to the brand name, make a domain pose as the company's service. */
const SERVICE_WORDS = /invest|resgate|saque|suporte|pix|login|conta|carteira|token|banco/;

export type Lookalike = { kind: 'homoglifo' | 'imita'; official: string } | null;

/**
 * Compares a registrable domain with the official ones: homoglyph (same visual skeleton),
 * typosquatting (edit distance ≤ 2), containing a full official label, or the brand name next
 * to a finance/support word ("aurora-suporte"). A domain that merely contains the brand word
 * ("padaria-aurora") does not match. Official domains themselves never match.
 */
export function findLookalike(host: string, brand: Brand): Lookalike {
  if (brand.domains.some((d) => d.domain === host)) return null;
  const info = parse(host, { allowPrivateDomains: true });
  const rawLabel = info.domainWithoutSuffix ?? host;
  const label = rawLabel.split('.').map(toUnicodeLabel).join('.');
  const sk = skeleton(label);

  for (const d of brand.domains) {
    if (sk === skeleton(d.label)) return { kind: 'homoglifo', official: d.domain };
  }
  // Prefer an official label contained in the candidate ("aurora-investimentos-resgate").
  for (const d of brand.domains) {
    if (d.label.length >= MIN_LABEL_FOR_TYPO && sk.includes(skeleton(d.label))) return { kind: 'imita', official: d.domain };
  }
  let best: { domain: string; dist: number } | null = null;
  for (const d of brand.domains) {
    const dist = editDistance(sk, skeleton(d.label));
    if (!best || dist < best.dist) best = { domain: d.domain, dist };
  }
  if (best && best.dist <= MAX_TYPO_DISTANCE && sk.length >= MIN_LABEL_FOR_TYPO) return { kind: 'imita', official: best.domain };
  const plain = label.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (best && brand.tokens.some((t) => sk.includes(skeleton(t))) && SERVICE_WORDS.test(plain)) {
    return { kind: 'imita', official: best.domain };
  }
  return null;
}

/** "não foi possível consultar …": the provider timed out, failed or does not know the domain. */
export const MSG_DOMAIN_UNAVAILABLE = 'não foi possível consultar a idade do domínio';

/**
 * Signals for a non-official link. `info` is the provider answer: a DomainInfo, or null when
 * the lookup timed out, failed or the domain is unknown (informational signal only).
 */
export function domainSignals(host: string, info: DomainInfo | null, brand: Brand, now: Date): Signal[] {
  if (parse(host).isIp) return [makeSignal('dominio_ip', 'o link aponta para um endereço IP, não para um site com nome')];
  const out: Signal[] = [];
  const look = findLookalike(host, brand);
  if (look?.kind === 'homoglifo') {
    out.push(makeSignal('dominio_homoglifo', `usa letras parecidas com as de um domínio oficial (${look.official})`));
  } else if (look?.kind === 'imita') {
    out.push(makeSignal('dominio_imita_oficial', `imita ${look.official}`));
  } else {
    const known = findKnownBrandImitation(host);
    if (known) out.push(makeSignal('dominio_imita_marca', `usa o nome ${known.nome} num domínio que não é da marca (o oficial é ${known.oficial})`));
  }

  const tld = parse(host, { allowPrivateDomains: true }).publicSuffix?.split('.').pop() ?? '';
  if (UNUSUAL_TLDS.has(tld)) out.push(makeSignal('dominio_tld_incomum', `terminação de domínio incomum (.${tld})`));

  if (!info) {
    out.push(makeSignal('dominio_sem_consulta', MSG_DOMAIN_UNAVAILABLE));
    return out;
  }
  const age = daysSince(info.registeredAt, now);
  if (age === null) out.push(makeSignal('dominio_sem_consulta', MSG_DOMAIN_UNAVAILABLE));
  else if (age < DOMAIN_NEW_DAYS) out.push(makeSignal('dominio_novo', `domínio criado há ${plural(age, 'dia', 'dias')}`));

  const cert = daysSince(info.certIssuedAt, now);
  if (cert !== null && cert < CERT_NEW_DAYS) {
    out.push(makeSignal('dominio_certificado_novo', `certificado de segurança emitido há ${plural(cert, 'dia', 'dias')}`));
  }
  if (info.dmarc === false) out.push(makeSignal('dominio_sem_dmarc', 'domínio sem proteção contra e-mail falso (DMARC)'));
  return out;
}
