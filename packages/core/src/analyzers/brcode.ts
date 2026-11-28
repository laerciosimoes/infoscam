/**
 * Pix BR Code ("copia e cola") parsing: EMV MPM TLV (2-digit ID, 2-digit length, value).
 * ID 26 holds the merchant account (subfield 00 = GUI "br.gov.bcb.pix", 01 = Pix key),
 * ID 59 the merchant name, ID 60 the city, ID 54 the amount, ID 63 the CRC16-CCITT
 * (poly 0x1021, init 0xFFFF) computed over everything up to and including "6304".
 */

export interface TlvField {
  id: string;
  value: string;
}

export interface BrCode {
  /** The exact payload, from "000201" through the 4 CRC chars. */
  raw: string;
  fields: TlvField[];
  /** Pix key from ID 26 subfield 01, trimmed; null when absent. */
  key: string | null;
  /** Dynamic Pix: payload location URL from ID 26 subfield 25; null when absent. */
  locationUrl: string | null;
  merchantName: string | null;
  merchantCity: string | null;
  amount: string | null;
  crc: string;
  crcValid: boolean;
}

/** Longest BR Code we accept (EMV limit is 512 chars). */
export const BRCODE_MAX_LENGTH = 512;
const PIX_GUI = 'br.gov.bcb.pix';

/** CRC16-CCITT-FALSE over the UTF-8 bytes of `data`, as 4 uppercase hex chars. */
export function crc16(data: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(data)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Parses a TLV sequence that must cover the whole string exactly. Returns null on any structural error. */
export function parseTlv(s: string): TlvField[] | null {
  const out: TlvField[] = [];
  let p = 0;
  while (p < s.length) {
    const id = s.slice(p, p + 2);
    const lenStr = s.slice(p + 2, p + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const value = s.slice(p + 4, p + 4 + len);
    if (value.length !== len) return null;
    out.push({ id, value });
    p += 4 + len;
  }
  return out;
}

/**
 * Reads one BR Code that starts at `start` in `text`, following TLV lengths until the
 * CRC field (ID 63, length 04). Returns null if the text there is not a well-formed BR Code.
 */
export function scanBrCode(text: string, start: number): BrCode | null {
  if (text.slice(start, start + 6) !== '000201') return null;
  const fields: TlvField[] = [];
  let p = start;
  while (p - start < BRCODE_MAX_LENGTH) {
    const id = text.slice(p, p + 2);
    const lenStr = text.slice(p + 2, p + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    if (id === '63') {
      if (len !== 4 || p + 8 - start > BRCODE_MAX_LENGTH) return null;
      const crc = text.slice(p + 4, p + 8);
      if (!/^[0-9A-Fa-f]{4}$/.test(crc)) return null;
      fields.push({ id, value: crc });
      return build(text.slice(start, p + 8), fields);
    }
    const value = text.slice(p + 4, p + 4 + len);
    if (value.length !== len) return null;
    fields.push({ id, value });
    p += 4 + len;
  }
  return null;
}

/** Parses a complete BR Code string (exactly one payload, surrounding whitespace allowed). */
export function parseBrCode(input: string): BrCode | null {
  const s = input.trim();
  const code = scanBrCode(s, 0);
  return code && code.raw.length === s.length ? code : null;
}

function build(raw: string, fields: TlvField[]): BrCode | null {
  const get = (id: string) => fields.find((f) => f.id === id)?.value ?? null;
  let key: string | null = null;
  let locationUrl: string | null = null;
  let isPix = false;
  for (const f of fields) {
    const n = Number(f.id);
    if (n < 26 || n > 51) continue; // merchant account information templates
    const sub = parseTlv(f.value);
    if (!sub) continue;
    const gui = sub.find((x) => x.id === '00')?.value;
    if (gui?.toLowerCase() !== PIX_GUI) continue;
    isPix = true;
    const k = sub.find((x) => x.id === '01')?.value?.trim();
    if (k) key = k;
    const loc = sub.find((x) => x.id === '25')?.value?.trim();
    if (loc) locationUrl = loc;
    break;
  }
  if (!isPix) return null;
  const crc = (get('63') ?? '').toUpperCase();
  return {
    raw,
    fields,
    key,
    locationUrl,
    merchantName: get('59')?.trim() || null,
    merchantCity: get('60')?.trim() || null,
    amount: get('54'),
    crc,
    crcValid: crc16(raw.slice(0, -4)) === crc,
  };
}

/**
 * The merchant name is attacker-controlled: keep letters, digits, space, "." and "-",
 * at most 30 chars, before it goes into any reason or Lina sentence.
 */
export function sanitizeMerchantName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N} .-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
    .trim();
}

function tlv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** Builds a static Pix BR Code (used by tests and to author fixtures). */
export function buildBrCode(o: {
  key?: string;
  locationUrl?: string;
  merchantName: string;
  merchantCity: string;
  amount?: string;
  txid?: string;
}): string {
  const account = tlv('00', PIX_GUI) + (o.key ? tlv('01', o.key) : '') + (o.locationUrl ? tlv('25', o.locationUrl) : '');
  const body =
    tlv('00', '01') +
    tlv('26', account) +
    tlv('52', '0000') +
    tlv('53', '986') +
    (o.amount ? tlv('54', o.amount) : '') +
    tlv('58', 'BR') +
    tlv('59', o.merchantName) +
    tlv('60', o.merchantCity) +
    tlv('62', tlv('05', o.txid ?? '***')) +
    '6304';
  return body + crc16(body);
}
