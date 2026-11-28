import { formatUnits, getAddress } from 'viem';

/** Largest uint256: what dapps (and drainers) send as "infinite" approval. */
export const MAX_UINT256 = 2n ** 256n - 1n;
/** Spec: "ilimitado" means ≥ 2^255 (covers MAX_UINT256 and the usual near-max variants). */
export const UNLIMITED_THRESHOLD = 2n ** 255n;
/** Permit2 amounts are uint160; its "infinite" approval is MAX_UINT160. */
export const MAX_UINT160 = 2n ** 160n - 1n;
/** Permit2 expirations are uint48; values this high mean "never expires" in practice. */
export const MAX_UINT48 = 2n ** 48n - 1n;

export function isUnlimited(amount: bigint, opts: { permit2?: boolean } = {}): boolean {
  return amount >= UNLIMITED_THRESHOLD || (!!opts.permit2 && amount >= MAX_UINT160);
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export type AddressCheck = 'ok' | 'formato' | 'checksum';

/**
 * EIP-55: an address is accepted when its hex part is all lowercase, all uppercase, or a valid
 * mixed-case checksum. Mixed case that does not match the checksum is a typo (or a trick).
 */
export function checkAddress(s: string): AddressCheck {
  if (!ADDRESS_RE.test(s)) return 'formato';
  const hex = s.slice(2);
  if (hex === hex.toLowerCase() || hex === hex.toUpperCase()) return 'ok';
  return getAddress(s.toLowerCase()) === s ? 'ok' : 'checksum';
}

/** Canonical form used for every comparison: lowercase (comparison is case-insensitive). */
export function lc(addr: string): string {
  return addr.toLowerCase();
}

/** EIP-55 checksummed form for display. */
export function checksum(addr: string): string {
  return getAddress(addr.toLowerCase());
}

/** "0x9f3a…30c1": 4 hex digits on each side, enough to compare by eye with what the wallet shows. */
export function shortAddress(addr: string): string {
  const a = addr.toLowerCase();
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/** "1250.5" → "1.250,5" (pt-BR grouping), exact (no rounding). */
export function ptBrNumber(decimalString: string): string {
  const neg = decimalString.startsWith('-');
  const [int = '0', frac] = (neg ? decimalString.slice(1) : decimalString).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${grouped}${frac ? `,${frac}` : ''}`;
}

export interface AmountUnit {
  simbolo: string;
  decimais: number;
}

/** Amount in base units → "1.250,5 USDC", "ilimitado", or "123 unidades" when decimals are unknown. */
export function formatAmount(amount: bigint, unit: AmountUnit | null, opts: { permit2?: boolean } = {}): string {
  if (isUnlimited(amount, opts)) return 'ilimitado';
  if (!unit) return `${ptBrNumber(amount.toString())} ${amount === 1n ? 'unidade' : 'unidades'}`;
  return `${ptBrNumber(formatUnits(amount, unit.decimais))} ${unit.simbolo}`;
}

/** Largest unix-seconds value a JS Date can represent (±8.64e15 ms). */
const MAX_DATE_SECONDS = 8_640_000_000_000n;

/** A deadline/expiration so far away it means "never": ≥ MAX_UINT48/2 or beyond what a date can show. */
export function isForever(unixSeconds: bigint): boolean {
  return unixSeconds >= MAX_UINT48 / 2n || unixSeconds > MAX_DATE_SECONDS;
}

/** Unix seconds → "01/01/2027" (UTC, so the demo reads the same everywhere); "sem prazo" when "forever". */
export function formatDate(unixSeconds: bigint): string {
  if (isForever(unixSeconds)) return 'sem prazo';
  const d = new Date(Number(unixSeconds) * 1000);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}
