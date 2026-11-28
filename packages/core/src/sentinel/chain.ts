import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { canonicalize } from '../canonical';
import type { SentinelEvent } from './events';

/** prevHash of the very first event. */
export const GENESIS_HASH = '0'.repeat(64);

export type EventBody = Omit<SentinelEvent, 'prevHash' | 'hash'>;

function bodyOf(e: EventBody | SentinelEvent): EventBody {
  const { ts, tipo, rota, ipHash, detalhe, simulado } = e;
  return simulado ? { ts, tipo, rota, ipHash, detalhe, simulado } : { ts, tipo, rota, ipHash, detalhe };
}

/** hash = SHA-256(prevHash + canonical JSON of the event without prevHash/hash), hex. */
export function hashEvent(prevHash: string, body: EventBody): string {
  return bytesToHex(sha256(utf8ToBytes(prevHash + canonicalize(bodyOf(body)))));
}

/** Links `body` after `prevHash`. */
export function chainEvent(prevHash: string, body: EventBody): SentinelEvent {
  const b = bodyOf(body);
  return { ...b, prevHash, hash: hashEvent(prevHash, b) };
}

/**
 * Checks a (possibly ring-trimmed) slice of the chain: every hash recomputes from its own
 * prevHash and body, and every prevHash equals the previous entry's hash. The first entry of a
 * trimmed buffer links to an evicted event, so its prevHash is taken as given.
 */
export function verifyChain(events: readonly SentinelEvent[]): boolean {
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (i > 0 && e.prevHash !== events[i - 1]!.hash) return false;
    let expected: string;
    try {
      expected = hashEvent(e.prevHash, e);
    } catch {
      return false;
    }
    if (e.hash !== expected) return false;
  }
  return true;
}

/** What the log's owner knows independently of the entries: the newest hash and how many were ever appended. */
export interface ChainState {
  lastHash: string;
  total: number;
  /** Ring-buffer capacity. */
  maxLen: number;
}

/**
 * Full check of an in-memory ring: links and hashes (verifyChain), plus the newest entry is
 * `lastHash` (catches deleting the newest), the length matches `total` (catches deletions
 * anywhere), and, while the ring has not wrapped, the first entry starts at GENESIS (catches
 * deleting the oldest). This shows tampering within one instance's memory; it is not anchored
 * anywhere external.
 */
export function verifyChainState(events: readonly SentinelEvent[], s: ChainState): boolean {
  if (events.length !== Math.min(s.total, s.maxLen)) return false;
  if (events.length === 0) return s.lastHash === GENESIS_HASH;
  if (events[events.length - 1]!.hash !== s.lastHash) return false;
  if (s.total <= s.maxLen && events[0]!.prevHash !== GENESIS_HASH) return false;
  return verifyChain(events);
}
