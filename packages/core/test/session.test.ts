import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../src/analyze';
import { extractEntities } from '../src/detect/extract';
import { registryPayloadSchema } from '../src/registry/types';
import { lookupEntity, MAX_SESSION_CODES, MSG_CODE_INVALID, MSG_CODE_UNCHECKABLE, MSG_TOO_MANY_CODES, verifyInput } from '../src/oracle';
import { createFixtureProvider } from '../src/providers/fixture';
import {
  currentWindow,
  liveCodeFor,
  parseSessionSecret,
  sessionCode,
  SESSION_WINDOW_SECONDS,
  verifyLiveCode,
  windowStart,
} from '../src/session/totp';
import { loadSigned } from './helpers';

/** Fixed secret (test only) and fake clock: 12:03 UTC = 09:03 in Brasília, 3 min into a window. */
const SECRET_HEX = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
const SECRET = parseSessionSecret(SECRET_HEX)!;
const NOW = new Date('2026-12-01T12:03:00Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);
const codeAt = (when: Date, assessor = 'marina-duarte') => sessionCode(SECRET, assessor, currentWindow(when));

const ASSESSORES = [
  { id: 'marina-duarte', nome: 'Marina Duarte', cargo: 'Assessora de investimentos' },
  { id: 'rafael-teixeira', nome: 'Rafael Teixeira', cargo: 'Especialista de atendimento' },
];

const run = (text: string, opts: { sessionSecret?: Uint8Array | null } = { sessionSecret: SECRET }, signed = loadSigned()) =>
  verifyInput(text, signed, NOW, opts);

describe('session/totp', () => {
  it('parses only hex secrets of at least 32 bytes', () => {
    expect(parseSessionSecret(SECRET_HEX)).toHaveLength(32);
    expect(parseSessionSecret(` ${SECRET_HEX.toUpperCase()} `)).toHaveLength(32);
    expect(parseSessionSecret(undefined)).toBeNull();
    expect(parseSessionSecret('')).toBeNull();
    expect(parseSessionSecret('abcd')).toBeNull();
    expect(parseSessionSecret(`${SECRET_HEX}0`)).toBeNull(); // odd length
    expect(parseSessionSecret(SECRET_HEX.replace('0', 'z'))).toBeNull();
  });

  it('codes are PF- + 6 digits, deterministic, per assessor and per window', () => {
    const w = currentWindow(NOW);
    const a = sessionCode(SECRET, 'marina-duarte', w);
    expect(a).toMatch(/^PF-\d{6}$/);
    expect(sessionCode(SECRET, 'marina-duarte', w)).toBe(a);
    expect(sessionCode(SECRET, 'rafael-teixeira', w)).not.toBe(a);
    expect(sessionCode(SECRET, 'marina-duarte', w + 1)).not.toBe(a);
    expect(sessionCode(new Uint8Array(32).fill(1), 'marina-duarte', w)).not.toBe(a);
  });

  it('refuses short secrets', () => {
    expect(() => sessionCode(new Uint8Array(16), 'marina-duarte', 1)).toThrow();
  });

  it('300 s windows', () => {
    expect(SESSION_WINDOW_SECONDS).toBe(300);
    expect(currentWindow(new Date('2026-12-01T12:04:59Z'))).toBe(currentWindow(new Date('2026-12-01T12:00:00Z')));
    expect(currentWindow(new Date('2026-12-01T12:05:00Z'))).toBe(currentWindow(NOW) + 1);
    expect(windowStart(currentWindow(NOW)).toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('accepts the current, the previous and the next window (clock skew) only', () => {
    expect(verifyLiveCode(codeAt(NOW), ASSESSORES, SECRET, NOW)?.assessor.nome).toBe('Marina Duarte');
    expect(verifyLiveCode(codeAt(minutesAgo(7)), ASSESSORES, SECRET, NOW)?.assessor.nome).toBe('Marina Duarte');
    expect(verifyLiveCode(codeAt(minutesAgo(12)), ASSESSORES, SECRET, NOW)).toBeNull();
    // Next window: the app's clock may be slightly ahead at a window boundary.
    expect(verifyLiveCode(codeAt(minutesAgo(-5)), ASSESSORES, SECRET, NOW)?.assessor.nome).toBe('Marina Duarte');
    expect(verifyLiveCode(codeAt(minutesAgo(-10)), ASSESSORES, SECRET, NOW)).toBeNull(); // two windows ahead
    expect(verifyLiveCode(codeAt(NOW, 'rafael-teixeira'), ASSESSORES, SECRET, NOW)?.assessor.id).toBe('rafael-teixeira');
    expect(verifyLiveCode('lixo', ASSESSORES, SECRET, NOW)).toBeNull();
  });

  it('liveCodeFor: rotation time and acceptance deadline', () => {
    const live = liveCodeFor(SECRET, 'marina-duarte', NOW);
    expect(live.codigo).toBe(codeAt(NOW));
    expect(live.trocaEm.toISOString()).toBe('2026-12-01T12:05:00.000Z');
    expect(live.validoAte.toISOString()).toBe('2026-12-01T12:10:00.000Z');
  });
});

describe('live session codes in the oracle (I/O matrix)', () => {
  it('current window → OFICIAL with the assessor name and deadline', () => {
    const r = run(codeAt(NOW));
    expect(r.itens).toEqual([
      {
        tipo: 'codigo',
        valor: codeAt(NOW),
        veredito: 'OFICIAL',
        motivos: ['consta no registro oficial assinado', 'código do assessor Marina Duarte (Aurora), válido até 09:10'],
      },
    ]);
  });

  it('previous window (7 min ago) → OFICIAL', () => {
    const r = run(codeAt(minutesAgo(7)));
    expect(r.itens).toMatchObject([{ tipo: 'codigo', veredito: 'OFICIAL' }]);
    expect(r.itens[0]?.motivos[1]).toBe('código do assessor Marina Duarte (Aurora), válido até 09:05');
  });

  it('expired (12 min ago) → NAO_RECONHECIDO, "código expirado ou inválido"', () => {
    expect(run(codeAt(minutesAgo(12))).itens).toMatchObject([
      { tipo: 'codigo', veredito: 'NAO_RECONHECIDO', motivos: [MSG_CODE_INVALID] },
    ]);
    expect(MSG_CODE_INVALID).toBe('código expirado ou inválido');
  });

  it('random code PF-000000 → NAO_RECONHECIDO', () => {
    const c = 'PF-000000';
    // Guard: the fixed secret must not happen to produce this code.
    expect([codeAt(NOW), codeAt(minutesAgo(5))]).not.toContain(c);
    expect(run(c).itens).toMatchObject([{ tipo: 'codigo', veredito: 'NAO_RECONHECIDO' }]);
  });

  it('code for an assessor that is not in the signed registry → NAO_RECONHECIDO', () => {
    expect(run(codeAt(NOW, 'golpista-falso')).itens).toMatchObject([{ tipo: 'codigo', veredito: 'NAO_RECONHECIDO' }]);
  });

  it('secret missing → live codes NAO_FOI_POSSIVEL_CONFIRMAR; static codes still checked', () => {
    for (const opts of [{}, { sessionSecret: null }]) {
      expect(run(codeAt(NOW), opts).itens).toMatchObject([
        { tipo: 'codigo', veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: [MSG_CODE_UNCHECKABLE] },
      ]);
      expect(run('PF-482913', opts).itens).toMatchObject([{ veredito: 'OFICIAL' }]);
      expect(run('PF-105377', opts).itens).toMatchObject([{ veredito: 'NAO_RECONHECIDO', motivos: ['código expirado'] }]);
    }
  });

  it('secret missing and no assessores in the registry → unknown code is just NAO_RECONHECIDO', () => {
    const reg = registryPayloadSchema.parse({ ...loadSigned().payload, assessores: [] });
    const [entity] = extractEntities('PF-123456');
    expect(lookupEntity(entity!, reg, NOW, {})).toMatchObject({ veredito: 'NAO_RECONHECIDO', motivos: [MSG_CODE_INVALID] });
    // With assessores listed, the same code fails closed.
    const withAssessores = registryPayloadSchema.parse(loadSigned().payload);
    expect(lookupEntity(entity!, withAssessores, NOW, {})).toMatchObject({ veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR' });
  });

  it(`checks at most ${MAX_SESSION_CODES} session codes per request`, () => {
    const codes = ['PF-482913', codeAt(NOW), 'PF-000001', codeAt(minutesAgo(5)), 'PF-000002'];
    const r = run(codes.join(' '));
    expect(r.itens.map((i) => i.veredito)).toEqual([
      'OFICIAL',
      'OFICIAL',
      'NAO_RECONHECIDO',
      'NAO_FOI_POSSIVEL_CONFIRMAR',
      'NAO_FOI_POSSIVEL_CONFIRMAR',
    ]);
    expect(r.itens[3]?.motivos).toEqual([MSG_TOO_MANY_CODES]);
    expect(MSG_TOO_MANY_CODES).toBe('muitos códigos na mesma consulta');
  });

  it('existing static session codes keep working with the secret set', () => {
    expect(run('PF-482913').itens).toMatchObject([{ veredito: 'OFICIAL' }]);
    expect(run('PF-105377').itens).toMatchObject([{ veredito: 'NAO_RECONHECIDO', motivos: ['código expirado'] }]);
  });

  it('tampered registry (assessores edited after signing) → NAO_FOI_POSSIVEL_CONFIRMAR', () => {
    const s = loadSigned();
    s.payload.assessores.push({ id: 'golpista-falso', nome: 'Golpista', cargo: 'Assessor' });
    const r = run(`${codeAt(NOW, 'golpista-falso')} ${codeAt(NOW)} PF-482913 PF-C-2026-001`, { sessionSecret: SECRET }, s);
    expect(r.itens).toHaveLength(4);
    for (const item of r.itens) expect(item.veredito).toBe('NAO_FOI_POSSIVEL_CONFIRMAR');
    expect(r.registro.assinatura_valida).toBe(false);
  });

  it('analyzeInput passes the secret through: live code alone is baixo', async () => {
    const provider = createFixtureProvider({ now: () => NOW });
    const r = await analyzeInput(`Seu assessor confirma o código ${codeAt(NOW)}.`, loadSigned(), NOW, provider, { sessionSecret: SECRET });
    expect(r.itens).toMatchObject([{ tipo: 'codigo', veredito: 'OFICIAL' }]);
    expect(r.geral.risco).toBe('baixo');
    const noSecret = await analyzeInput(codeAt(NOW), loadSigned(), NOW, provider);
    expect(noSecret.itens).toMatchObject([{ veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR' }]);
    expect(noSecret.geral.risco).not.toBe('baixo');
  });

  it('uncheckable code + fake link: Lina still talks about the dangerous link', async () => {
    const provider = createFixtureProvider({ now: () => NOW });
    const r = await analyzeInput(`Código ${codeAt(NOW)}. Acesse https://aurora-investimentos-resgate.example/liberar`, loadSigned(), NOW, provider);
    expect(r.itens).toMatchObject([
      { tipo: 'codigo', veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR' },
      { tipo: 'link', veredito: 'NAO_RECONHECIDO', risco: 'perigo' },
    ]);
    expect(r.geral.risco).toBe('perigo');
    expect(r.geral.lina).not.toContain('Não consegui confirmar nada');
    expect(r.geral.lina).toContain('Pare um instante');
    expect(r.geral.lina).toContain('imita');
  });
});
