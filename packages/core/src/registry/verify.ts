import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import { hexToBytes } from '@noble/hashes/utils.js';
import { canonicalBytes } from '../canonical';
import { PINNED_KID, PINNED_PUBLIC_KEY_HEX, REVOKED_KIDS } from './public-key';
import { registryPayloadSchema, signatureSchema, type RegistryPayload, type SignedRegistry } from './types';

// Synchronous SHA-512 for ed25519 (works the same in Node and in the browser).
ed.hashes.sha512 = sha512;

export type VerifyReason =
  | 'ok'
  | 'malformed'
  | 'unknown_key'
  | 'revoked_key'
  | 'bad_signature'
  | 'not_yet_valid'
  | 'expired'
  | 'rollback';

export interface VerifyOptions {
  /** Minimum accepted registry version (anti-rollback guard). */
  minVersion?: number;
}

export interface VerifyResult {
  ok: boolean;
  reason: VerifyReason;
  /** True only when the Ed25519 signature checked out against the pinned key. */
  signatureValid: boolean;
  /** Parsed payload when its shape is valid (present even if the signature fails). */
  payload?: RegistryPayload;
}

/**
 * Verifies a signed registry against the pinned public key, its validity window and optional minVersion.
 * Never throws: any unexpected failure is reported as not ok (fail-closed).
 */
export function verifyRegistry(signed: SignedRegistry, now: Date, opts: VerifyOptions = {}): VerifyResult {
  try {
    const parsedPayload = registryPayloadSchema.safeParse(signed?.payload);
    const parsedSig = signatureSchema.safeParse(signed?.signature);
    if (!parsedPayload.success || !parsedSig.success) {
      return { ok: false, reason: 'malformed', signatureValid: false };
    }
    const payload = parsedPayload.data;
    const sig = parsedSig.data;
    if (REVOKED_KIDS.includes(sig.kid)) {
      return { ok: false, reason: 'revoked_key', signatureValid: false, payload };
    }
    if (sig.kid !== PINNED_KID) {
      return { ok: false, reason: 'unknown_key', signatureValid: false, payload };
    }
    // Sign/verify over the raw (unparsed) payload so extra fields are covered too.
    const message = canonicalBytes(signed.payload);
    const valid = ed.verify(hexToBytes(sig.signature), message, hexToBytes(PINNED_PUBLIC_KEY_HEX));
    if (!valid) return { ok: false, reason: 'bad_signature', signatureValid: false, payload };

    if (opts.minVersion !== undefined && payload.version < opts.minVersion) {
      return { ok: false, reason: 'rollback', signatureValid: true, payload };
    }

    const t = now.getTime();
    if (Number.isNaN(t)) return { ok: false, reason: 'expired', signatureValid: true, payload };
    if (t < Date.parse(payload.issued_at)) {
      return { ok: false, reason: 'not_yet_valid', signatureValid: true, payload };
    }
    if (t >= Date.parse(payload.valid_until)) {
      return { ok: false, reason: 'expired', signatureValid: true, payload };
    }
    return { ok: true, reason: 'ok', signatureValid: true, payload };
  } catch {
    return { ok: false, reason: 'malformed', signatureValid: false };
  }
}
