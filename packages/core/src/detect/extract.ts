import { parse } from 'tldts';
import { formatCnpj, isValidCnpj } from './cnpj';
import {
  normalizeCnpj,
  normalizeEvmAddress,
  normalizeLinkHost,
  normalizePixEmail,
  normalizePixEvp,
  normalizePixPhone,
  normalizeSessionCode,
} from './normalize';

export type EntityType = 'link' | 'cnpj' | 'pix' | 'carteira' | 'codigo';
export type PixKind = 'email' | 'phone' | 'evp';

export interface Entity {
  tipo: EntityType;
  /** Normalized value used for registry lookup. */
  value: string;
  /** Human-readable value (normalized, never the raw input). */
  display: string;
  pixKind?: PixKind;
  /** CNPJ only: whether the check digits are valid. */
  valid?: boolean;
}

interface Match {
  start: number;
  end: number;
  priority: number;
  entity: Entity;
}

/** Reserved TLDs (RFC 2606) used by the fictional world; bare hosts on them count as links. */
const RESERVED_TLDS = new Set(['example', 'test']);
/** Real TLDs that are mostly file extensions; a bare "relatorio.zip" is a file, not a link. */
const FILE_EXTENSION_TLDS = new Set(['zip', 'mov', 'md', 'py', 'sh', 'pl', 'rs']);
const TRAILING_PUNCT = /[.,;:!?)\]}>'"»]+$/;

type Detector = {
  priority: number;
  regex: RegExp;
  build: (text: string) => Entity | null;
};

// Lower priority number wins when two matches overlap (e.g. an email's domain is not a link).
const DETECTORS: Detector[] = [
  {
    priority: 0,
    regex: /\bhttps?:\/\/[^\s<>"'`]+/gi,
    build: (t) => linkEntity(t),
  },
  {
    priority: 1,
    // Local part must start after a separator; the domain must not continue past the match.
    regex:
      /(?<=^|[\s<>()[\]{},;:"'«»])[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?![\p{L}\p{N}_@-]|\.[\p{L}\p{N}_-])/giu,
    build: (t) => {
      const v = normalizePixEmail(t);
      return { tipo: 'pix', value: v, display: v, pixKind: 'email' };
    },
  },
  {
    priority: 2,
    regex: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    build: (t) => {
      const v = normalizePixEvp(t);
      return { tipo: 'pix', value: v, display: v, pixKind: 'evp' };
    },
  },
  {
    priority: 3,
    regex: /\b0x[0-9a-f]{40}\b/gi,
    build: (t) => {
      const v = normalizeEvmAddress(t);
      return v ? { tipo: 'carteira', value: v, display: v } : null;
    },
  },
  {
    priority: 4,
    // Numeric or alphanumeric (12 × [0-9A-Z] + 2 check digits), punctuation optional.
    regex:
      /(?<![\p{L}\p{N}./-])[0-9a-z]{2}\.?[0-9a-z]{3}\.?[0-9a-z]{3}\/?[0-9a-z]{4}-?\d{2}(?![\p{L}\p{N}/-])/giu,
    build: (t) => {
      const d = normalizeCnpj(t);
      // At least one digit in the base so plain words with a number suffix are not CNPJs.
      if (d.length !== 14 || !/\d/.test(d.slice(0, 12))) return null;
      return { tipo: 'cnpj', value: d, display: formatCnpj(d), valid: isValidCnpj(d) };
    },
  },
  {
    priority: 5,
    regex: /\bPF-\d{6}\b/gi,
    build: (t) => {
      const v = normalizeSessionCode(t);
      return v ? { tipo: 'codigo', value: v, display: v } : null;
    },
  },
  {
    // Brazilian mobile/landline: optional +55, DDD (no zeros), 8–9 digit number.
    priority: 6,
    regex: /(?<![\w+])(?:\+?55[\s-]?)?(?:\([1-9]{2}\)|[1-9]{2})[\s-]?9?\d{4}[\s-]?\d{4}(?!\d)/g,
    build: (t) => {
      const v = normalizePixPhone(t);
      return v ? { tipo: 'pix', value: v, display: v, pixKind: 'phone' } : null;
    },
  },
  {
    priority: 7,
    // Unicode-aware boundaries: a host glued to a letter/digit (e.g. "çaurora...") is not a match.
    regex:
      /(?<![\p{L}\p{N}._@-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?![\p{L}\p{N}_@-])(?:\/[^\s<>"'`]*)?/giu,
    build: (t) => {
      const host = t.split('/')[0] ?? '';
      const info = parse(host, { allowPrivateDomains: true });
      const tld = info.publicSuffix?.split('.').pop() ?? '';
      if (!info.isIcann && !info.isPrivate && !RESERVED_TLDS.has(tld)) return null;
      if (FILE_EXTENSION_TLDS.has(tld) && !/^www\./i.test(host)) return null;
      return linkEntity(t);
    },
  },
];

function linkEntity(raw: string): Entity | null {
  const host = normalizeLinkHost(raw);
  return host ? { tipo: 'link', value: host, display: host } : null;
}

/**
 * Finds links, CNPJs, Pix keys, EVM addresses and session codes in free text.
 * Works for a single value or a whole pasted message. Results are in order of
 * appearance and deduplicated by (tipo, normalized value).
 */
export function extractEntities(text: string): Entity[] {
  const matches: Match[] = [];
  for (const det of DETECTORS) {
    for (const m of text.matchAll(det.regex)) {
      let raw = m[0];
      if (det.priority === 0 || det.priority === 7) raw = raw.replace(TRAILING_PUNCT, '');
      if (det.priority === 1 && m.index > 0 && text[m.index - 1] === '@') continue;
      const entity = det.build(raw);
      if (!entity) continue;
      matches.push({ start: m.index, end: m.index + raw.length, priority: det.priority, entity });
    }
  }

  const accepted: Match[] = [];
  for (const m of [...matches].sort((a, b) => a.priority - b.priority || a.start - b.start)) {
    if (accepted.some((a) => m.start < a.end && a.start < m.end)) continue;
    accepted.push(m);
  }
  accepted.sort((a, b) => a.start - b.start);

  const seen = new Set<string>();
  const out: Entity[] = [];
  for (const { entity } of accepted) {
    const key = `${entity.tipo}:${entity.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entity);
  }
  return out;
}
