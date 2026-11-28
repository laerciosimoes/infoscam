import { describe, expect, it } from 'vitest';
import { verifyRegistry } from '../src/registry/verify';
import { loadSigned, NOW } from './helpers';

describe('verifyRegistry', () => {
  it('accepts the committed registry with the pinned key', () => {
    expect(verifyRegistry(loadSigned(), NOW)).toMatchObject({ ok: true, reason: 'ok', signatureValid: true });
  });

  it('rejects a tampered payload', () => {
    const s = loadSigned();
    s.payload.domains.push('aurora-investimentos-resgate.example');
    expect(verifyRegistry(s, NOW)).toMatchObject({ ok: false, reason: 'bad_signature', signatureValid: false });
  });

  it('rejects an unknown kid even with a well-formed signature', () => {
    const s = loadSigned();
    (s.signature as any).kid = 'attacker';
    expect(verifyRegistry(s, NOW)).toMatchObject({ ok: false, reason: 'unknown_key' });
  });

  it('rejects an expired or not-yet-valid registry', () => {
    expect(verifyRegistry(loadSigned(), new Date('2027-01-15T00:00:00Z'))).toMatchObject({
      ok: false,
      reason: 'expired',
      signatureValid: true,
    });
    expect(verifyRegistry(loadSigned(), new Date('2026-11-01T00:00:00Z'))).toMatchObject({
      ok: false,
      reason: 'not_yet_valid',
    });
  });

  it('never throws on garbage', () => {
    expect(verifyRegistry({ payload: null, signature: null }, NOW).ok).toBe(false);
    expect(verifyRegistry(undefined as any, NOW).ok).toBe(false);
    const s = loadSigned();
    (s.signature as any).signature = 'zz';
    expect(verifyRegistry(s, NOW).ok).toBe(false);
  });
});
