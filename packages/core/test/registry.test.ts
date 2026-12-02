import { describe, expect, it } from 'vitest';
import { verifyRegistry } from '../src/registry/verify';
import { PINNED_MIN_VERSION } from '../src/registry/public-key';
import { verifyInput } from '../src/oracle';
import { analyzeInput } from '../src/analyze';
import { createFixtureProvider } from '../src/providers/fixture';
import { loadSigned, NOW } from './helpers';

describe('verifyRegistry', () => {
  it('accepts the committed registry with the pinned key and version', () => {
    expect(verifyRegistry(loadSigned(), NOW, { minVersion: PINNED_MIN_VERSION })).toMatchObject({
      ok: true,
      reason: 'ok',
      signatureValid: true,
    });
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

  it('rejects older registry versions when minVersion is enforced (anti-rollback)', () => {
    const s = loadSigned();
    expect(verifyRegistry(s, NOW, { minVersion: 99 })).toMatchObject({
      ok: false,
      reason: 'rollback',
      signatureValid: true,
    });
    const oracleRes = verifyInput('https://aurora-investimentos.example', s, NOW, { minRegistryVersion: 99 });
    expect(oracleRes.itens[0]!.veredito).toBe('NAO_FOI_POSSIVEL_CONFIRMAR');
    expect(oracleRes.itens[0]!.motivos[0]).toMatch(/rollback/i);
  });

  it('flags revoked domains, Pix keys and wallets as NAO_RECONHECIDO and perigo', async () => {
    const s = loadSigned();
    const res = verifyInput('Acesse https://portal-antigo-aurora.example ou pague antigo-pix@aurora-investimentos.example', s, NOW);
    expect(res.itens.every((i) => i.veredito === 'NAO_RECONHECIDO' && i.revogado === true)).toBe(true);
    expect(res.itens[0]!.motivos[0]).toMatch(/REVOGADO/);

    const analise = await analyzeInput('https://portal-antigo-aurora.example', s, NOW, createFixtureProvider({ now: () => NOW }));
    expect(analise.geral.risco).toBe('perigo');
  });

  it('never throws on garbage', () => {
    expect(verifyRegistry({ payload: null, signature: null }, NOW).ok).toBe(false);
    expect(verifyRegistry(undefined as any, NOW).ok).toBe(false);
    const s = loadSigned();
    (s.signature as any).signature = 'zz';
    expect(verifyRegistry(s, NOW).ok).toBe(false);
  });
});
