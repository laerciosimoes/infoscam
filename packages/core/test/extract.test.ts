import { describe, expect, it } from 'vitest';
import { extractEntities } from '../src/detect/extract';

describe('extractEntities', () => {
  it('detects each single-value type', () => {
    expect(extractEntities('https://www.aurora-investimentos.example/resgate')).toMatchObject([
      { tipo: 'link', value: 'aurora-investimentos.example' },
    ]);
    expect(extractEntities('12.345.678/0001-95')).toMatchObject([{ tipo: 'cnpj', value: '12345678000195' }]);
    expect(extractEntities('pix@Aurora-Investimentos.example')).toMatchObject([
      { tipo: 'pix', pixKind: 'email', value: 'pix@aurora-investimentos.example' },
    ]);
    expect(extractEntities('+55 (11) 98765-4321')).toMatchObject([
      { tipo: 'pix', pixKind: 'phone', value: '+5511987654321' },
    ]);
    expect(extractEntities('688C4B81-1D8B-45C2-96CB-97AB33A94490')).toMatchObject([
      { tipo: 'pix', pixKind: 'evp', value: '688c4b81-1d8b-45c2-96cb-97ab33a94490' },
    ]);
    expect(extractEntities('0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451')).toMatchObject([
      { tipo: 'carteira', value: '0xe4b5a0590002bc1c9d0e5f4fd98749ffd51d5451' },
    ]);
    expect(extractEntities('is-482913')).toMatchObject([{ tipo: 'codigo', value: 'IS-482913' }]);
    expect(extractEntities('pf-482913')).toMatchObject([{ tipo: 'codigo', value: 'PF-482913' }]);
  });

  it('detects bare hosts only on known or reserved TLDs', () => {
    expect(extractEntities('acesse aurora-investimentos.example.')).toMatchObject([
      { tipo: 'link', value: 'aurora-investimentos.example' },
    ]);
    expect(extractEntities('golpe.com.br/pagar')).toMatchObject([{ tipo: 'link', value: 'golpe.com.br' }]);
    expect(extractEntities('fim.Depois a gente fala. S.A. R$ 1.500,00')).toEqual([]);
  });

  it('does not match a bare host glued to a preceding letter or digit', () => {
    for (const v of ['çaurora-investimentos.example/pagar', '9aurora-investimentos.example']) {
      expect(extractEntities(v).some((e) => e.value === 'aurora-investimentos.example')).toBe(false);
    }
  });

  it('requires email boundaries on both sides', () => {
    for (const v of ['pix!pix@aurora-investimentos.example', 'pix@aurora-investimentos.example1']) {
      expect(extractEntities(v).some((e) => e.value === 'pix@aurora-investimentos.example')).toBe(false);
    }
    expect(extractEntities('Pix: pix@aurora-investimentos.example.')).toMatchObject([
      { tipo: 'pix', value: 'pix@aurora-investimentos.example' },
    ]);
  });

  it('skips bare hosts on file-extension TLDs but keeps scheme/www links', () => {
    expect(extractEntities('veja o relatorio.zip anexo')).toEqual([]);
    expect(extractEntities('https://relatorio.zip')).toMatchObject([{ tipo: 'link', value: 'relatorio.zip' }]);
    expect(extractEntities('www.relatorio.zip')).toMatchObject([{ tipo: 'link', value: 'relatorio.zip' }]);
  });

  it('detects alphanumeric CNPJs instead of a link fragment', () => {
    expect(extractEntities('CNPJ 12.ABC.345/01DE-35')).toMatchObject([
      { tipo: 'cnpj', value: '12ABC34501DE35', display: '12.ABC.345/01DE-35', valid: true },
    ]);
    expect(extractEntities('12abc34501de35')).toMatchObject([{ tipo: 'cnpj', value: '12ABC34501DE35' }]);
  });

  it('does not turn an email domain into a link', () => {
    const r = extractEntities('pix@aurora-investimentos.example');
    expect(r).toHaveLength(1);
    expect(r[0]?.tipo).toBe('pix');
  });

  it('converts unicode lookalike hosts to punycode', () => {
    const r = extractEntities('https://аurora-investimentos.example');
    expect(r[0]?.tipo).toBe('link');
    expect(r[0]?.value).not.toBe('aurora-investimentos.example');
    expect(r[0]?.value.startsWith('xn--')).toBe(true);
  });

  it('extracts a whole message in order of appearance, deduplicated', () => {
    const msg =
      'Olá! Aqui é da Aurora. Acesse https://aurora-investimentos-resgate.example/login, ' +
      'confirme o CNPJ 12.345.678/0001-95 e pague a taxa no Pix pix@aurora-investimentos.example. ' +
      'De novo o CNPJ: 12345678000195 e o link https://aurora-investimentos-resgate.example';
    expect(extractEntities(msg).map((e) => [e.tipo, e.value])).toEqual([
      ['link', 'aurora-investimentos-resgate.example'],
      ['cnpj', '12345678000195'],
      ['pix', 'pix@aurora-investimentos.example'],
    ]);
  });

  it('finds nothing in plain chat', () => {
    expect(extractEntities('olá, tudo bem?')).toEqual([]);
  });
});
