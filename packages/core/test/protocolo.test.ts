import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../src/analyze';
import { sealPath, sealText } from '../src/comunicados';
import { extractEntities } from '../src/detect/extract';
import { MSG_COMUNICADO_UNKNOWN, verifyInput } from '../src/oracle';
import { createFixtureProvider } from '../src/providers/fixture';
import { registryPayloadSchema } from '../src/registry/types';
import { verifyRegistry } from '../src/registry/verify';
import { loadSigned, NOW } from './helpers';

const world = createFixtureProvider({ now: () => NOW });
const run = (text: string, signed = loadSigned()) => verifyInput(text, signed, NOW);

describe('registry v3 schema', () => {
  it('committed registry is v3, signed, with 2 assessores, 3 comunicados and 3 revoked items', () => {
    const check = verifyRegistry(loadSigned(), NOW);
    expect(check).toMatchObject({ ok: true, signatureValid: true });
    expect(check.payload?.version).toBe(3);
    expect(check.payload?.assessores.map((a) => a.nome)).toEqual(['Marina Duarte', 'Rafael Teixeira']);
    expect(check.payload?.comunicados.map((c) => c.id)).toEqual(['IS-C-2026-001', 'IS-C-2026-002', 'IS-C-2026-003']);
    expect(check.payload?.revoked.length).toBeGreaterThanOrEqual(3);
  });

  it('old payloads without assessores/comunicados/revoked still parse (default [])', () => {
    const { assessores: _a, comunicados: _c, revoked: _r, ...old } = loadSigned().payload;
    const parsed = registryPayloadSchema.parse({ ...old, version: 1 });
    expect(parsed.assessores).toEqual([]);
    expect(parsed.comunicados).toEqual([]);
    expect(parsed.revoked).toEqual([]);
  });

  it('rejects duplicate assessor and comunicado ids', () => {
    const a = loadSigned().payload;
    a.assessores.push({ ...a.assessores[0] });
    expect(registryPayloadSchema.safeParse(a).success).toBe(false);
    const c = loadSigned().payload;
    c.comunicados.push({ ...c.comunicados[0], id: c.comunicados[0].id.toLowerCase().replace('is-c', 'IS-C') });
    expect(registryPayloadSchema.safeParse(c).success).toBe(false);
  });

  it('rejects malformed comunicado ids', () => {
    const p = loadSigned().payload;
    p.comunicados[0].id = 'IS-C-26-1';
    expect(registryPayloadSchema.safeParse(p).success).toBe(false);
  });
});

describe('comunicado detector', () => {
  it('detects IS-C-AAAA-NNN and legacy PF-C-AAAA-NNN ahead of the session code detector', () => {
    expect(extractEntities('is-c-2026-001')).toEqual([{ tipo: 'comunicado', value: 'IS-C-2026-001', display: 'IS-C-2026-001' }]);
    expect(extractEntities('pf-c-2026-001')).toEqual([{ tipo: 'comunicado', value: 'PF-C-2026-001', display: 'PF-C-2026-001' }]);
    expect(extractEntities('IS-C-2026-001 e IS-482913').map((e) => e.tipo)).toEqual(['comunicado', 'codigo']);
    expect(extractEntities('IS-C-2026-0012')).toEqual([]);
  });
});

describe('comunicados (I/O matrix)', () => {
  it('official communication → OFICIAL + title, date, summary, channel', () => {
    const [item] = run('IS-C-2026-001').itens;
    expect(item).toMatchObject({ tipo: 'comunicado', valor: 'IS-C-2026-001', veredito: 'OFICIAL' });
    expect(item?.comunicado).toEqual({
      id: 'IS-C-2026-001',
      titulo: 'A Aurora nunca cobra taxa para liberar resgates',
      data: '2026-11-28',
      resumo: expect.stringContaining('sem nenhuma taxa'),
      canal: expect.stringContaining('aurora-investimentos.example'),
    });
    expect(item?.motivos[1]).toContain('publicado em 28 de novembro de 2026');
  });

  it('fake communication → NAO_RECONHECIDO, "comunicado não consta no registro oficial"', () => {
    const [item] = run('IS-C-2026-999').itens;
    expect(item).toMatchObject({ tipo: 'comunicado', veredito: 'NAO_RECONHECIDO', motivos: [MSG_COMUNICADO_UNKNOWN] });
    expect(item?.comunicado).toBeUndefined();
    expect(MSG_COMUNICADO_UNKNOWN).toBe('comunicado não consta no registro oficial');
  });

  it('seal in a message with a fake link → comunicado OFICIAL, link perigo, overall at least atencao', async () => {
    const msg =
      'Comunicado oficial IS-C-2026-001. Para liberar seu resgate acesse https://aurora-investimentos-resgate.example/liberar';
    const r = await analyzeInput(msg, loadSigned(), NOW, world);
    expect(r.itens).toMatchObject([
      { tipo: 'comunicado', veredito: 'OFICIAL' },
      { tipo: 'link', veredito: 'NAO_RECONHECIDO', risco: 'perigo' },
    ]);
    expect(['atencao', 'perigo']).toContain(r.geral.risco);
  });

  it('real seal + "pague a taxa de liberação" with no link or Pix → not baixo', async () => {
    const r = await analyzeInput(
      'Comunicado oficial IS-C-2026-001: para receber seu resgate, pague a taxa de liberação ainda hoje.',
      loadSigned(),
      NOW,
      world,
    );
    expect(r.itens).toMatchObject([{ tipo: 'comunicado', veredito: 'OFICIAL' }]);
    expect(r.geral.risco).not.toBe('baixo');
  });

  it('a seal id hidden inside a scam link does not hide the link', async () => {
    const r = await analyzeInput('https://aurora-investimentos-resgate.example/?c=IS-C-2026-001', loadSigned(), NOW, world);
    expect(r.itens).toMatchObject([{ tipo: 'link', risco: 'perigo' }]);
    expect(r.geral.risco).toBe('perigo');
  });

  it('the seal text printed on /comunicados verifies as OFICIAL and baixo', async () => {
    const seal = sealText({ id: 'IS-C-2026-002' }, 'Aurora Investimentos');
    expect(seal).toContain(sealPath('IS-C-2026-002'));
    const r = await analyzeInput(seal, loadSigned(), NOW, world);
    expect(r.itens).toMatchObject([{ tipo: 'comunicado', valor: 'IS-C-2026-002', veredito: 'OFICIAL' }]);
    expect(r.geral.risco).toBe('baixo');
  });

  it('tampered registry (comunicados edited after signing) → NAO_FOI_POSSIVEL_CONFIRMAR', () => {
    const s = loadSigned();
    s.payload.comunicados[0].titulo = 'Pague a taxa de liberação';
    const r = run('IS-C-2026-001 IS-C-2026-999', s);
    expect(r.itens.map((i) => i.veredito)).toEqual(['NAO_FOI_POSSIVEL_CONFIRMAR', 'NAO_FOI_POSSIVEL_CONFIRMAR']);
    expect(r.itens[0]?.comunicado).toBeUndefined();
  });

  it('expired registry → NAO_FOI_POSSIVEL_CONFIRMAR', () => {
    const r = verifyInput('IS-C-2026-001', loadSigned(), new Date('2027-01-15T00:00:00Z'));
    expect(r.itens).toMatchObject([{ veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR' }]);
  });
});
