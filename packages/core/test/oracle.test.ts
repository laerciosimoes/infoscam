import { describe, expect, it } from 'vitest';
import { MSG_NOTHING_FOUND, verifyInput } from '../src/oracle';
import { buildBrCode } from '../src/analyzers/brcode';
import { loadSigned, NOW } from './helpers';

const run = (text: string, now = NOW, signed = loadSigned()) => verifyInput(text, signed, now);

describe('oracle (I/O matrix)', () => {
  it('official link', () => {
    const r = run('https://www.aurora-investimentos.example/resgate');
    expect(r.itens).toEqual([
      { tipo: 'link', valor: 'aurora-investimentos.example', veredito: 'OFICIAL', motivos: expect.any(Array) },
    ]);
    expect(r.registro).toEqual({ versao: 2, assinatura_valida: true, dentro_da_validade: true, valido_ate: '2026-12-28T00:00:00Z' });
  });

  it('unknown lookalike link', () => {
    expect(run('https://aurora-investimentos-resgate.example').itens).toMatchObject([
      { tipo: 'link', veredito: 'NAO_RECONHECIDO', motivos: ['não consta no registro oficial'] },
    ]);
  });

  it('official CNPJ in any formatting', () => {
    for (const v of ['12345678000195', '12.345.678/0001-95']) {
      expect(run(v).itens).toMatchObject([{ tipo: 'cnpj', valor: '12.345.678/0001-95', veredito: 'OFICIAL' }]);
    }
  });

  it('invalid CNPJ check digits', () => {
    expect(run('12.345.678/0001-00').itens).toMatchObject([
      { tipo: 'cnpj', veredito: 'NAO_RECONHECIDO', motivos: ['CNPJ inválido'] },
    ]);
  });

  it('valid but unknown CNPJ', () => {
    expect(run('11.222.333/0001-81').itens).toMatchObject([
      { tipo: 'cnpj', veredito: 'NAO_RECONHECIDO', motivos: ['não consta no registro oficial'] },
    ]);
  });

  it('wallet is case-insensitive (wallets and contracts)', () => {
    for (const v of [
      '0xE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451',
      '0xe4b5a0590002bc1c9d0e5f4fd98749ffd51d5451',
      '0XE4B5A0590002BC1C9D0E5F4FD98749FFD51D5451',
      '0xC7D81F45DB45FF1D48152320809BF3CEDF2F58CB',
    ]) {
      expect(run(v).itens).toMatchObject([{ tipo: 'carteira', veredito: 'OFICIAL' }]);
    }
    expect(run('0x0000000000000000000000000000000000000001').itens).toMatchObject([
      { tipo: 'carteira', veredito: 'NAO_RECONHECIDO' },
    ]);
  });

  it('Pix keys: email, phone and EVP', () => {
    for (const v of ['PIX@aurora-investimentos.example', '(11) 98765-4321', '+5511987654321', '688c4b81-1d8b-45c2-96cb-97ab33a94490']) {
      expect(run(v).itens).toMatchObject([{ tipo: 'pix', veredito: 'OFICIAL' }]);
    }
    for (const v of ['pix@aurora-resgate.example', '(11) 91234-5678', '00000000-0000-4000-8000-000000000000']) {
      expect(run(v).itens).toMatchObject([{ tipo: 'pix', veredito: 'NAO_RECONHECIDO' }]);
    }
  });

  it('session codes: active, expired, unknown', () => {
    expect(run('PF-482913').itens).toMatchObject([{ tipo: 'codigo', veredito: 'OFICIAL' }]);
    expect(run('PF-105377').itens).toMatchObject([
      { tipo: 'codigo', veredito: 'NAO_RECONHECIDO', motivos: ['código expirado'] },
    ]);
    // Unknown code: with the live-code secret it is simply not recognized; without it, it cannot be
    // told apart from a live code, so it fails closed (static codes above are still checked).
    const sessionSecret = new Uint8Array(32).fill(7);
    expect(verifyInput('PF-999999', loadSigned(), NOW, { sessionSecret }).itens).toMatchObject([
      { tipo: 'codigo', veredito: 'NAO_RECONHECIDO' },
    ]);
    expect(run('PF-999999').itens).toMatchObject([{ tipo: 'codigo', veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR' }]);
  });

  it('whole message: one item per entity, in order, deduplicated', () => {
    const msg =
      'Urgente! Seu resgate está bloqueado. Entre em https://aurora-investimentos-resgate.example/liberar ' +
      'e pague a taxa para o CNPJ 12.345.678/0001-95 via Pix pix@aurora-investimentos.example. ' +
      'Repito: 12345678000195.';
    expect(run(msg).itens.map((i) => [i.tipo, i.veredito])).toEqual([
      ['link', 'NAO_RECONHECIDO'],
      ['cnpj', 'OFICIAL'],
      ['pix', 'OFICIAL'],
    ]);
  });

  it('nothing recognizable', () => {
    const r = run('olá, tudo bem?');
    expect(r.itens).toEqual([]);
    expect(r.mensagem).toBe(MSG_NOTHING_FOUND);
  });

  it('tampered registry: every item NAO_FOI_POSSIVEL_CONFIRMAR', () => {
    const s = loadSigned();
    s.payload.domains.push('aurora-investimentos-resgate.example');
    const r = run('https://aurora-investimentos-resgate.example 12.345.678/0001-00 PF-482913', NOW, s);
    expect(r.itens).toHaveLength(3);
    expect(r.itens.every((i) => i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR')).toBe(true);
    expect(r.itens.every((i) => JSON.stringify(i.motivos) === JSON.stringify(['assinatura do registro oficial inválida']))).toBe(true);
    expect(r.registro.assinatura_valida).toBe(false);
  });

  it('expired registry: every item NAO_FOI_POSSIVEL_CONFIRMAR', () => {
    const r = run('https://aurora-investimentos.example 12345678000195', new Date('2027-01-15T00:00:00Z'));
    expect(r.itens).toHaveLength(2);
    expect(r.itens.every((i) => i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR')).toBe(true);
    for (const i of r.itens) expect(i.motivos).toEqual(['registro oficial fora da validade']);
    expect(r.registro).toMatchObject({ assinatura_valida: true, dentro_da_validade: false });
  });

  it('malformed registry never yields OFICIAL and never throws', () => {
    const r = verifyInput('https://aurora-investimentos.example', { payload: 'x', signature: 42 }, NOW);
    expect(r.itens).toEqual([
      { tipo: 'link', valor: 'aurora-investimentos.example', veredito: 'NAO_FOI_POSSIVEL_CONFIRMAR', motivos: ['registro oficial ilegível'] },
    ]);
    expect(r.registro.versao).toBeNull();
  });

  it('host glued to a preceding letter is not the official domain', () => {
    const r = run('çaurora-investimentos.example/pagar');
    expect(r.itens.some((i) => i.veredito === 'OFICIAL')).toBe(false);
  });

  it('email key embedded in a longer token is not the official Pix key', () => {
    for (const v of ['pix!pix@aurora-investimentos.example', 'pix@aurora-investimentos.example1']) {
      expect(run(v).itens.some((i) => i.veredito === 'OFICIAL')).toBe(false);
    }
  });

  it('alphanumeric CNPJ: valid but unknown, and invalid check digits', () => {
    expect(run('12.ABC.345/01DE-35').itens).toEqual([
      { tipo: 'cnpj', valor: '12.ABC.345/01DE-35', veredito: 'NAO_RECONHECIDO', motivos: ['não consta no registro oficial'] },
    ]);
    expect(run('12.abc.345/01de-00').itens).toMatchObject([
      { tipo: 'cnpj', valor: '12.ABC.345/01DE-00', veredito: 'NAO_RECONHECIDO', motivos: ['CNPJ inválido'] },
    ]);
  });

  it('never returns a numeric score', () => {
    const r = run('https://aurora-investimentos-resgate.example');
    expect(JSON.stringify(r)).not.toMatch(/score|pontuacao|risco/);
  });

  describe('BR Code: OFICIAL only with official key AND valid CRC AND official merchant', () => {
    const official = { key: 'pix@aurora-investimentos.example', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' };

    it('all three → OFICIAL', () => {
      expect(run(buildBrCode(official)).itens).toMatchObject([{ tipo: 'pix', veredito: 'OFICIAL' }]);
    });

    it('official key with an invalid CRC → NAO_RECONHECIDO', () => {
      const code = buildBrCode(official);
      expect(run(`${code.slice(0, -4)}0000`).itens).toMatchObject([
        { tipo: 'pix', veredito: 'NAO_RECONHECIDO', motivos: ['Pix copia-e-cola não confere com o registro oficial'] },
      ]);
    });

    it('official key with another merchant name → NAO_RECONHECIDO', () => {
      expect(run(buildBrCode({ ...official, merchantName: 'JOAO P SILVA' })).itens).toMatchObject([
        { tipo: 'pix', veredito: 'NAO_RECONHECIDO', motivos: ['Pix copia-e-cola não confere com o registro oficial'] },
      ]);
    });

    it('official CNPJ as the Pix key → OFICIAL; unknown CNPJ key → NAO_RECONHECIDO', () => {
      expect(run(buildBrCode({ ...official, key: '12345678000195' })).itens).toMatchObject([{ tipo: 'pix', veredito: 'OFICIAL' }]);
      expect(run(buildBrCode({ ...official, key: '11222333000181' })).itens).toMatchObject([{ tipo: 'pix', veredito: 'NAO_RECONHECIDO' }]);
    });

    it('dynamic code served by an official domain → OFICIAL', () => {
      const code = buildBrCode({ locationUrl: 'pix.aurora-investimentos.example/qr/v2/9f2c', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
      expect(run(code).itens.map((i) => [i.tipo, i.veredito])).toEqual([
        ['pix', 'OFICIAL'],
        ['link', 'OFICIAL'],
      ]);
    });
  });
});
