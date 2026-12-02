import { describe, expect, it } from 'vitest';
import { extractEntities } from '../src/detect/extract';
import { findRevogado, lookupEntity, MSG_REVOGADO_ACAO } from '../src/oracle';
import { REVOKED_KIDS } from '../src/registry/public-key';
import { registryPayloadSchema, type RegistryPayload } from '../src/registry/types';
import { verifyRegistry } from '../src/registry/verify';
import { loadSigned, NOW } from './helpers';

/** The committed payload plus revocations (not signed: lookupEntity works on an already verified payload). */
function withRevogados(revogados: unknown[]): RegistryPayload {
  const raw = loadSigned().payload;
  return registryPayloadSchema.parse({ ...raw, revogados });
}

const one = (text: string) => {
  const e = extractEntities(text)[0];
  if (!e) throw new Error(`no entity in ${text}`);
  return e;
};

describe('revogação de itens do registro', () => {
  const reg = withRevogados([
    { tipo: 'link', valor: 'aurora-ri.example', revogado_em: '2026-11-30T15:00:00Z', motivo: 'domínio desativado' },
    { tipo: 'pix', valor: '+55 11 98765-4321', revogado_em: '2026-11-30T15:00:00Z', motivo: 'chave Pix vazada' },
    { tipo: 'cnpj', valor: '11.222.333/0001-81', revogado_em: '2026-11-29T12:00:00Z', motivo: 'empresa incorporada' },
  ]);

  it('a revoked value is never OFICIAL, even while still listed as active', () => {
    // aurora-ri.example and the phone key are still in domains/pix_keys: revocation must win.
    expect(reg.domains).toContain('aurora-ri.example');
    const link = lookupEntity(one('https://aurora-ri.example/resgate'), reg, NOW, {});
    expect(link.veredito).toBe('NAO_RECONHECIDO');
    expect(link.revogado).toEqual({ em: '2026-11-30T15:00:00Z', motivo: 'domínio desativado' });
    expect(link.motivos).toEqual(['revogado do registro oficial em 30 de novembro de 2026: domínio desativado', MSG_REVOGADO_ACAO]);

    const pix = lookupEntity(one('pix +5511987654321'), reg, NOW, {});
    expect(pix.veredito).toBe('NAO_RECONHECIDO');
    expect(pix.motivos[0]).toContain('chave Pix vazada');
  });

  it('matches regardless of formatting', () => {
    expect(findRevogado(one('11222333000181'), reg.revogados)?.motivo).toBe('empresa incorporada');
    expect(findRevogado(one('HTTPS://AURORA-RI.EXAMPLE'), reg.revogados)?.motivo).toBe('domínio desativado');
  });

  it('only the revoked value is affected; the rest of the registry stays official', () => {
    expect(lookupEntity(one('https://www.aurora-investimentos.example'), reg, NOW, {}).veredito).toBe('OFICIAL');
    expect(lookupEntity(one('pix pix@aurora-investimentos.example'), reg, NOW, {}).veredito).toBe('OFICIAL');
  });

  it('a revocation of another type does not leak across types', () => {
    const r = withRevogados([{ tipo: 'cnpj', valor: '12.345.678/0001-95', revogado_em: '2026-11-30T15:00:00Z', motivo: 'x' }]);
    expect(lookupEntity(one('https://aurora-investimentos.example'), r, NOW, {}).veredito).toBe('OFICIAL');
    expect(lookupEntity(one('12.345.678/0001-95'), r, NOW, {}).veredito).toBe('NAO_RECONHECIDO');
  });

  it('older payloads without revogados still parse (default [])', () => {
    const raw = loadSigned().payload;
    delete raw.revogados;
    expect(registryPayloadSchema.parse(raw).revogados).toEqual([]);
  });

  it('rejects malformed revocations', () => {
    const raw = loadSigned().payload;
    expect(registryPayloadSchema.safeParse({ ...raw, revogados: [{ tipo: 'email', valor: 'x', revogado_em: '2026-11-30T15:00:00Z', motivo: 'x' }] }).success).toBe(false);
    expect(registryPayloadSchema.safeParse({ ...raw, revogados: [{ tipo: 'link', valor: 'x.example', revogado_em: 'ontem', motivo: 'x' }] }).success).toBe(false);
  });
});

describe('chave revogada e registro antigo', () => {
  it('a registry signed by a revoked key is revoked_key, before any signature check', () => {
    const s = loadSigned();
    (s.signature as any).kid = REVOKED_KIDS[0];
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
