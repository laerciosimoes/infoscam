import { describe, expect, it } from 'vitest';
import { extractEntities } from '../src/detect/extract';
import { lookupEntity } from '../src/oracle';
import { REVOKED_KIDS } from '../src/registry/public-key';
import { registryPayloadSchema, type RegistryPayload } from '../src/registry/types';
import { verifyRegistry } from '../src/registry/verify';
import { loadSigned, NOW } from './helpers';

/** The committed payload with other revocations (not signed: lookupEntity works on an already verified payload). */
function withRevoked(revoked: unknown[]): RegistryPayload {
  return registryPayloadSchema.parse({ ...loadSigned().payload, revoked });
}

const one = (text: string) => {
  const e = extractEntities(text)[0];
  if (!e) throw new Error(`no entity in ${text}`);
  return e;
};

describe('revogação de itens do registro', () => {
  it('a revoked value is never OFICIAL, even while still listed as active', () => {
    const reg = withRevoked([
      { kind: 'domain', value: 'aurora-ri.example', revoked_at: '2026-11-30T15:00:00Z', reason: 'domínio desativado' },
    ]);
    // aurora-ri.example was left in domains by mistake: revocation must win.
    expect(reg.domains).toContain('aurora-ri.example');
    const link = lookupEntity(one('https://AURORA-RI.example/resgate'), reg, NOW, {});
    expect(link).toMatchObject({ veredito: 'NAO_RECONHECIDO', revogado: true });
    expect(link.motivos[0]).toContain('domínio desativado');
  });

  it('a revocation of another kind does not leak across types; the rest stays official', () => {
    const reg = withRevoked([{ kind: 'cnpj', value: '12.345.678/0001-95', revoked_at: '2026-11-30T15:00:00Z', reason: 'x' }]);
    expect(lookupEntity(one('https://www.aurora-investimentos.example'), reg, NOW, {}).veredito).toBe('OFICIAL');
    expect(lookupEntity(one('12.345.678/0001-95'), reg, NOW, {})).toMatchObject({ veredito: 'NAO_RECONHECIDO', revogado: true });
  });
});

describe('chave revogada e registro antigo', () => {
  it('a registry signed by a revoked key is revoked_key, before any signature check', () => {
    const s = loadSigned();
    (s.signature as { kid: string }).kid = REVOKED_KIDS[0]!;
    expect(verifyRegistry(s, NOW)).toMatchObject({ ok: false, reason: 'revoked_key', signatureValid: false });
  });

  it('rollback: a validly signed registry older than the version already seen is not trusted', () => {
    const v = loadSigned().payload.version as number;
    expect(verifyRegistry(loadSigned(), NOW, { minVersion: v })).toMatchObject({ ok: true });
    expect(verifyRegistry(loadSigned(), NOW, { minVersion: v + 1 })).toMatchObject({
      ok: false,
      reason: 'rollback',
      signatureValid: true,
    });
  });

  it('a stale copy stops being trusted at valid_until, however long a cache keeps it', () => {
    const until = new Date(loadSigned().payload.valid_until as string);
    expect(verifyRegistry(loadSigned(), new Date(until.getTime() - 1)).ok).toBe(true);
    expect(verifyRegistry(loadSigned(), until)).toMatchObject({ ok: false, reason: 'expired' });
  });
});
