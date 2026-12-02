import { parse } from 'tldts';
import { scanBrCode, type BrCode } from '../analyzers/brcode';
import { formatCnpj, isValidCnpj } from './cnpj';
import {
  formatCpf,
  isValidCpf,
  looksLikeMobile,
  normalizeCnpj,
  normalizeCpf,
  normalizeEvmAddress,
  normalizeLinkHost,
  normalizePixEmail,
  normalizePixEvp,
  normalizePixPhone,
  normalizeComunicadoId,
  normalizeSessionCode,
} from './normalize';

export type EntityType = 'link' | 'cnpj' | 'pix' | 'carteira' | 'codigo' | 'comunicado';
export type PixKind = 'email' | 'phone' | 'evp' | 'cpf' | 'cnpj';

export interface Entity {
  tipo: EntityType;
  /** Normalized value used for registry lookup. */
  value: string;
  /** Human-readable value (normalized, never the raw input). */
  display: string;
  pixKind?: PixKind;
  /** CNPJ only: whether the check digits are valid. */
  valid?: boolean;
  /** Pix only: the BR Code ("copia e cola") the key was read from. */
  brcode?: BrCode;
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
  build: (text: string) => Entity | null;
  /** When set, the match only counts if this appears within CONTEXT_REACH chars around it. */
  context?: RegExp;
} & ({ regex: RegExp; scan?: never } | { scan: (text: string) => { index: number; raw: string }[]; regex?: never });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Classifies and normalizes the key found inside a BR Code. */
function pixKeyEntity(code: BrCode): Pick<Entity, 'value' | 'display' | 'pixKind'> {
  const key = code.key;
  if (!key) {
    const host = code.locationUrl ? normalizeLinkHost(code.locationUrl) : null;
    return host
      ? { value: `brcode:${host}`, display: `Pix copia-e-cola dinâmico (${host})` }
      : { value: 'brcode:sem-chave', display: 'Pix copia-e-cola sem chave' };
  }
  const k = key.trim();
  if (k.includes('@')) {
    const v = normalizePixEmail(k);
    return { value: v, display: v, pixKind: 'email' };
  }
  if (UUID.test(k)) {
    const v = normalizePixEvp(k);
    return { value: v, display: v, pixKind: 'evp' };
  }
  if (/^\+\d+$/.test(k)) {
    const v = normalizePixPhone(k);
    if (v) return { value: v, display: v, pixKind: 'phone' };
  }
  if (/^\d{11}$/.test(k) && isValidCpf(k)) return { value: k, display: formatCpf(k), pixKind: 'cpf' };
  const c = normalizeCnpj(k);
  if (c.length === 14 && isValidCnpj(c)) return { value: c, display: formatCnpj(c), pixKind: 'cnpj' };
  return { value: k, display: k };
}

const CONTEXT_REACH = 40;

const BRCODE_START = /(?<![0-9A-Za-z])000201/g;

// Lower priority number wins when two matches overlap (e.g. an email's domain is not a link).
const DETECTORS: Detector[] = [
  {
    // Pix BR Code: wins over the key, the URL and any number inside it.
    priority: -1,
    scan: (text) => {
      const out: { index: number; raw: string }[] = [];
      for (const m of text.matchAll(BRCODE_START)) {
        const code = scanBrCode(text, m.index);
        if (code) out.push({ index: m.index, raw: code.raw });
      }
      return out;
    },
    build: (t) => {
      const code = scanBrCode(t, 0);
      if (!code) return null;
      return { tipo: 'pix', ...pixKeyEntity(code), brcode: code };
    },
  },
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
    // CPF as a Pix key: formatted ddd.ddd.ddd-dd, or 11 bare digits that are not a mobile number.
    // Only near the words "pix"/"chave": a CPF on a receipt is not a payment key.
    priority: 4.5,
    context: /\b(pix|chave)\b/i,
    regex: /(?<![\p{L}\p{N}./+-])(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})(?![\p{L}\p{N}/-]|\.\d)/gu,
    build: (t) => {
      const d = normalizeCpf(t);
      if (!isValidCpf(d)) return null;
      if (!t.includes('.') && looksLikeMobile(d)) return null;
      return { tipo: 'pix', value: d, display: formatCpf(d), pixKind: 'cpf' };
    },
  },
  {
    // Official communication seal id (IS-C-AAAA-NNN or legacy PF-C-AAAA-NNN): wins over session code.
    priority: 4.9,
    regex: /\b(?:IS|PF)-C-\d{4}-\d{3}\b/gi,
    build: (t) => {
      const v = normalizeComunicadoId(t);
      return v ? { tipo: 'comunicado', value: v, display: v } : null;
    },
  },
  {
    priority: 5,
    regex: /\b(?:IS|PF)-\d{6}\b/gi,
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
 * Finds links, CNPJs, Pix keys, EVM addresses, session codes and communication ids in free text.
 * Works for a single value or a whole pasted message. Results are in order of
 * appearance and deduplicated by (tipo, normalized value).
 */
export function extractEntities(text: string): Entity[] {
  const matches: Match[] = [];
  for (const det of DETECTORS) {
    const found = det.scan ? det.scan(text) : [...text.matchAll(det.regex)].map((m) => ({ index: m.index, raw: m[0] }));
    for (const m of found) {
      let raw = m.raw;
      if (det.priority === 0 || det.priority === 7) raw = raw.replace(TRAILING_PUNCT, '');
      if (det.priority === 1 && m.index > 0 && text[m.index - 1] === '@') continue;
      if (det.context && !det.context.test(text.slice(Math.max(0, m.index - CONTEXT_REACH), m.index + raw.length + CONTEXT_REACH))) {
        continue;
      }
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
  const push = (entity: Entity) => {
    // BR Codes dedupe on their exact payload: the same key may also appear plain, or several codes may lack a key.
    const key = entity.brcode ? `brcode:${entity.brcode.raw}` : `${entity.tipo}:${entity.value}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entity);
  };
  for (const { entity } of accepted) {
    push(entity);
    // Dynamic Pix: the payload location host is analyzed as a link of its own.
    const loc = entity.brcode && !entity.brcode.key ? entity.brcode.locationUrl : null;
    const link = loc ? linkEntity(loc) : null;
    if (link) push(link);
  }
  return out;
}
