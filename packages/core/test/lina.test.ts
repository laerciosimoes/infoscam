import { describe, expect, it } from 'vitest';
import { linaMessage, type LinaInput } from '../src/lina/templates';

const base: LinaInput = { risco: 'baixo', situacao: 'nao_reconhecido', pedeSeed: false };
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;

describe('linaMessage', () => {
  const cases: [string, LinaInput, RegExp][] = [
    ['seed (Regra 1)', { ...base, risco: 'perigo', pedeSeed: true, empresa: 'Aurora Investimentos' }, /a Aurora Investimentos nunca pede isso/],
    ['seed without brand', { ...base, risco: 'perigo', pedeSeed: true }, /nenhuma empresa séria pede isso/],
    ['nao_confirmado', { ...base, situacao: 'nao_confirmado', risco: 'atencao' }, /Não consegui confirmar/],
    ['sem_itens baixo', { ...base, situacao: 'sem_itens' }, /Não encontrei link/],
    ['sem_itens atencao', { ...base, situacao: 'sem_itens', risco: 'atencao', motivoPrincipal: 'cria pressa' }, /Motivo principal: Cria pressa\.$/],
    ['so_oficial baixo', { ...base, situacao: 'so_oficial', empresa: 'Aurora Investimentos' }, /canais oficiais da Aurora Investimentos/],
    ['so_oficial atencao', { ...base, situacao: 'so_oficial', risco: 'atencao', motivoPrincipal: 'cria pressa' }, /constam no registro oficial, mas/],
    ['misto atencao', { ...base, situacao: 'misto', risco: 'atencao' }, /mistura dados oficiais/],
    ['misto perigo', { ...base, situacao: 'misto', risco: 'perigo', empresa: 'Aurora Investimentos' }, /não são da Aurora Investimentos/],
    ['nao_reconhecido perigo', { ...base, risco: 'perigo', motivoPrincipal: 'imita aurora-investimentos.example', empresa: 'Aurora Investimentos' }, /Motivo principal: Imita aurora-investimentos\.example\.$/],
    ['nao_reconhecido atencao', { ...base, risco: 'atencao', motivoPrincipal: 'CNPJ baixado na Receita' }, /Motivo principal: CNPJ baixado na Receita\.$/],
    ['nao_reconhecido baixo with brand', { ...base, empresa: 'Aurora Investimentos' }, /A Aurora Investimentos confirma/],
    ['nao_reconhecido baixo without brand', base, /de quem está cobrando/],
  ];

  it.each(cases)('%s', (_name, input, expected) => {
    const t = linaMessage(input);
    expect(t).toMatch(expected);
    expect(t).toMatch(/canal oficial|canais oficiais/);
    expect(t).not.toMatch(/invista|recomend/i);
    // Main sentence(s) plus at most one "Motivo principal" sentence.
    expect(sentences(t.replace(/ Motivo principal: .*$/, ''))).toBeLessThanOrEqual(2);
  });

  it('omits the reason sentence when there is none', () => {
    expect(linaMessage({ ...base, risco: 'atencao' })).not.toMatch(/Motivo principal/);
  });
});
