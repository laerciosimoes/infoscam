import { parse } from 'tldts';
import { cnpjChars } from './cnpj';

/**
 * URL or bare host → lowercase registrable domain (e.g. "aurora-investimentos.example").
 * Unicode hosts become punycode via the WHATWG URL parser, so homoglyphs never match.
 * Returns null when the input is not a usable hostname.
 */
export function normalizeLinkHost(input: string): string | null {
  const raw = input.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
  let host: string;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    host = url.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
  if (!host) return null;
  const info = parse(host, { allowPrivateDomains: true });
  if (info.isIp) return host;
  return info.domain ?? null;
}

/** CNPJ → 14 uppercase [0-9A-Z] chars without punctuation. */
export function normalizeCnpj(input: string): string {
  return cnpjChars(input);
}

export function normalizeEvmAddress(input: string): string | null {
  const a = input.trim();
  return /^0x[0-9a-f]{40}$/i.test(a) ? a.toLowerCase() : null;
}

export function normalizePixEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** Brazilian phone → E.164 ("+5511987654321"). Returns null if not 10–11 national digits. */
export function normalizePixPhone(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return `+55${d}`;
}

export function normalizePixEvp(input: string): string {
  return input.trim().toLowerCase();
}

export function normalizeSessionCode(input: string): string | null {
  const c = input.trim().toUpperCase();
  return /^(?:IS|PF)-\d{6}$/.test(c) ? c : null;
}

/** Official communication id → "IS-C-2026-001" (accepts legacy "PF-C-..."). */
export function normalizeComunicadoId(input: string): string | null {
  const c = input.trim().toUpperCase();
  return /^(?:IS|PF)-C-\d{4}-\d{3}$/.test(c) ? c : null;
}

/** Validates a CPF by its two check digits (punctuation allowed). */
export function isValidCpf(input: string): boolean {
  const d = input.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** CPF → 11 digits. */
export function normalizeCpf(input: string): string {
  return input.replace(/\D/g, '');
}

export function formatCpf(digits: string): string {
  return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

/** An 11-digit string that is also a valid Brazilian mobile number (DDD + 9 + 8 digits). */
export function looksLikeMobile(digits: string): boolean {
  return /^[1-9]{2}9\d{8}$/.test(digits);
}

/** Normalizes a registry Pix key of the given type for comparison. */
export function normalizePixKey(type: 'email' | 'phone' | 'evp', key: string): string | null {
  switch (type) {
    case 'email':
      return normalizePixEmail(key);
    case 'phone':
      return normalizePixPhone(key);
    case 'evp':
      return normalizePixEvp(key);
  }
}
