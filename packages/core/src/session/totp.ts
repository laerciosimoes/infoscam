import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { normalizeSessionCode } from '../detect/normalize';
import type { Assessor } from '../registry/types';

/**
 * Live session codes for the assessor's official app (TOTP-style, stateless).
 * code = "IS-" + 6 digits from HMAC-SHA256(secret, "is-sessao:v1:<assessorId>:<window>"),
 * with 300 s windows. Also verifies legacy "PF-" codes using "pf-sessao:v1:...".
 */

export const SESSION_WINDOW_SECONDS = 300;
/** Minimum secret length (bytes). */
export const SESSION_SECRET_MIN_BYTES = 32;

const WINDOW_MS = SESSION_WINDOW_SECONDS * 1000;

/** The 5-minute window index that contains `now`. */
export function currentWindow(now: Date): number {
  return Math.floor(now.getTime() / WINDOW_MS);
}

/** Start of a window, as a Date. */
export function windowStart(window: number): Date {
  return new Date(window * WINDOW_MS);
}

/**
 * Parses INFOSCAM_SESSION_SECRET / PEGAFRAUDE_SESSION_SECRET (hex, >= 32 bytes).
 * Missing or invalid -> null (fail-closed).
 */
export function parseSessionSecret(hex: string | undefined | null): Uint8Array | null {
  const h = (hex ?? '').trim().toLowerCase();
  if (h.length < SESSION_SECRET_MIN_BYTES * 2 || h.length % 2 !== 0 || !/^[0-9a-f]+$/.test(h)) return null;
  try {
    return hexToBytes(h);
  } catch {
    return null;
  }
}

function assertSecret(secret: Uint8Array): void {
  if (!(secret instanceof Uint8Array) || secret.length < SESSION_SECRET_MIN_BYTES) {
    throw new Error(`session secret must be at least ${SESSION_SECRET_MIN_BYTES} bytes`);
  }
}

function formatTruncated(secret: Uint8Array, prefix: 'IS' | 'PF', domain: string, assessorId: string, window: number): string {
  assertSecret(secret);
  if (!Number.isSafeInteger(window) || window < 0) throw new Error('invalid window');
  const mac = hmac(sha256, secret, utf8ToBytes(`${domain}:${assessorId}:${window}`));
  const offset = mac[mac.length - 1]! & 0x0f;
  const bin =
    ((mac[offset]! & 0x7f) << 24) | (mac[offset + 1]! << 16) | (mac[offset + 2]! << 8) | mac[offset + 3]!;
  return `${prefix}-${String(bin % 1_000_000).padStart(6, '0')}`;
}

/** The code an assessor's app shows during `window`, e.g. "IS-048213". */
export function sessionCode(secret: Uint8Array, assessorId: string, window: number): string {
  return formatTruncated(secret, 'IS', 'is-sessao:v1', assessorId, window);
}

/** Constant-time comparison of two strings of the same expected length. */
function constantTimeEqual(a: string, b: string): boolean {
  const x = utf8ToBytes(a);
  const y = utf8ToBytes(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export interface LiveCodeMatch {
  assessor: Assessor;
  /** End of the acceptance period of the matched code (end of the window after the one that issued it). */
  validoAte: Date;
}

/**
 * Checks a live code against every assessor of the (already verified) registry, for the current,
 * the previous and the next window (clock skew). Every candidate is compared in constant time.
 */
export function verifyLiveCode(
  code: string,
  assessores: readonly Assessor[],
  secret: Uint8Array,
  now: Date,
): LiveCodeMatch | null {
  const c = normalizeSessionCode(code);
  if (!c) return null;
  const w = currentWindow(now);
  if (!Number.isSafeInteger(w) || w < 1) return null;
  let match: LiveCodeMatch | null = null;
  for (const assessor of assessores) {
    for (const win of [w, w - 1, w + 1]) {
      const hitIs = constantTimeEqual(formatTruncated(secret, 'IS', 'is-sessao:v1', assessor.id, win), c);
      const hitPf = constantTimeEqual(formatTruncated(secret, 'PF', 'pf-sessao:v1', assessor.id, win), c);
      if ((hitIs || hitPf) && !match) match = { assessor, validoAte: windowStart(win + 2) };
    }
  }
  return match;
}

/** What the assessor's demo app shows now. */
export interface LiveCode {
  codigo: string;
  /** When the app switches to the next code. */
  trocaEm: Date;
  /** Until when the investor can still check this code. */
  validoAte: Date;
}

export function liveCodeFor(secret: Uint8Array, assessorId: string, now: Date): LiveCode {
  const w = currentWindow(now);
  return { codigo: sessionCode(secret, assessorId, w), trocaEm: windowStart(w + 1), validoAte: windowStart(w + 2) };
}
