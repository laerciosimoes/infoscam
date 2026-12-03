import { describe, expect, it } from 'vitest';
import { makeSignal } from '../src/analyzers/signal';
import { bandFor, cappedScore, GROUP_CAPS, scoreItem, scoreSignals, summarize } from '../src/risk/engine';

const s = makeSignal;

describe('risk engine', () => {
  it('bands: 0–29 baixo, 30–69 atenção, 70–100 perigo', () => {
    expect([0, 29, 30, 69, 70, 100].map(bandFor)).toEqual(['baixo', 'baixo', 'atencao', 'atencao', 'perigo', 'perigo']);
  });

  it('group caps enforce configured ceilings', () => {
    expect(GROUP_CAPS).toEqual({ cnpj: 20, dominio: 25, conteudo: 25, pix: 15, carteira: 15 });
  });

  it('caps each group before summing', () => {
    const domain = [s('dominio_novo', 'a'), s('dominio_imita_oficial', 'b'), s('dominio_sem_dmarc', 'c')]; // 35 → 25
    expect(cappedScore(domain)).toBe(25);
    expect(cappedScore([...domain, s('cnpj_recente', 'd'), s('pix_fora_do_registro', 'e')])).toBe(45);
  });

  it('decisive signals set a floor before the sum (Regra 1)', () => {
    const r = scoreSignals([s('texto_pede_seed', 'x')]);
    expect(r.score).toBe(25);
    expect(r.risco).toBe('perigo');
  });

  it('combination rules raise the band and explain why', () => {
    const r = scoreSignals([s('dominio_novo', 'a'), s('dominio_imita_oficial', 'b')]);
    expect(r.risco).toBe('perigo');
    expect(r.motivos).toEqual(['domínio recém-criado que imita um domínio oficial']);
    expect(scoreSignals([s('dominio_novo', 'a')]).risco).toBe('baixo');
  });

  it('Regra 3: OFICIAL items are baixo whatever the heuristics say', () => {
    expect(scoreItem('OFICIAL', [s('texto_pede_seed', 'x'), s('dominio_homoglifo', 'y')])).toEqual({ score: 0, risco: 'baixo', motivos: [] });
  });

  it('summary ignores OFICIAL items, keeps the worst item and flags mixed messages', () => {
    const r = summarize({
      itens: [
        { veredito: 'OFICIAL', signals: [s('dominio_homoglifo', 'ignored')], risco: 'baixo' },
        { veredito: 'NAO_RECONHECIDO', signals: [], risco: 'baixo' },
      ],
      textSignals: [],
    });
    expect(r.score).toBe(0);
    expect(r.risco).toBe('atencao');
    expect(r.motivos).toContain('a mensagem mistura dados oficiais com dados que não constam no registro');
  });

  it('summary sums across groups: fee text + Pix outside the registry is perigo', () => {
    const r = summarize({
      itens: [{ veredito: 'NAO_RECONHECIDO', signals: [s('pix_fora_do_registro', 'p')], risco: 'baixo' }],
      textSignals: [s('texto_taxa_liberacao', 't'), s('texto_urgencia', 'u')],
    });
    expect(r.score).toBe(35);
    expect(r.risco).toBe('perigo');
  });

  it('item combos never fire across different items', () => {
    const r = summarize({
      itens: [
        { veredito: 'NAO_RECONHECIDO', signals: [s('dominio_novo', 'novo')], risco: 'baixo' },
        { veredito: 'NAO_RECONHECIDO', signals: [s('dominio_imita_oficial', 'imita')], risco: 'baixo' },
      ],
      textSignals: [],
    });
    expect(r.risco).toBe('baixo');
    expect(r.motivos).toEqual([]);
  });

  it('an untrusted registry floors the message even with no items', () => {
    expect(summarize({ itens: [], textSignals: [], registroNaoConfirmado: true }).risco).toBe('atencao');
  });

  it('an unconfirmed registry never reads as baixo', () => {
    const r = summarize({ itens: [{ veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', signals: [], risco: 'baixo' }], textSignals: [] });
    expect(r.risco).toBe('atencao');
  });
});
