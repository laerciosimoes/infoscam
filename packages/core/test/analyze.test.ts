import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeInput, publicAnalysis, type AnalysisResult } from '../src/analyze';
import { buildBrCode } from '../src/analyzers/brcode';
import { createFixtureProvider } from '../src/providers/fixture';
import type { WorldProvider } from '../src/providers/types';
import { loadSigned, NOW } from './helpers';

const world = createFixtureProvider({ now: () => NOW });
const run = (text: string, provider: WorldProvider = world, signed = loadSigned()) => analyzeInput(text, signed, NOW, provider);
const motivos = (r: AnalysisResult, i = 0) => r.itens[i]?.motivos ?? [];

describe('analyzeInput (I/O matrix)', () => {
  it('new lookalike domain → NAO_RECONHECIDO, perigo, age and "imita" reasons', async () => {
    const r = await run('https://aurora-investimentos-resgate.example');
    expect(r.itens[0]).toMatchObject({ tipo: 'link', veredito: 'NAO_RECONHECIDO', risco: 'perigo' });
    expect(motivos(r)).toContain('domínio criado há 4 dias');
    expect(motivos(r)).toContain('imita aurora-investimentos.example');
    expect(r.geral.risco).toBe('perigo');
  });

  it('homoglyph domain → at least atenção, "letras parecidas" reason', async () => {
    const r = await run('https://аurora-investimentos.example');
    expect(r.itens[0]?.veredito).toBe('NAO_RECONHECIDO');
    expect(['atencao', 'perigo']).toContain(r.itens[0]?.risco);
    expect(motivos(r).some((m) => m.startsWith('usa letras parecidas com as de um domínio oficial'))).toBe(true);
  });

  it('old unrelated domain → baixo, but Lina says only the registry makes it official', async () => {
    const r = await run('https://padaria-do-ze.example');
    expect(r.itens[0]).toMatchObject({ veredito: 'NAO_RECONHECIDO', risco: 'baixo' });
    expect(r.geral.risco).toBe('baixo');
    expect(r.geral.lina).toMatch(/só é oficial o que consta no registro/);
  });

  it('domain absent from fixtures → informational reason, risk from the remaining signals', async () => {
    const r = await run('https://desconhecido-total.example');
    expect(r.itens[0]).toMatchObject({ veredito: 'NAO_RECONHECIDO', risco: 'baixo' });
    expect(motivos(r)).toContain('não foi possível consultar a idade do domínio');
    expect(r.pontuacao.itens[0]).toBe(0);
  });

  it('young CNPJ with unrelated CNAE and divergent name → atenção or worse, each reason listed', async () => {
    const r = await run('Somos a Aurora Investimentos, CNPJ 11.222.333/0001-81');
    expect(['atencao', 'perigo']).toContain(r.itens[0]?.risco);
    expect(motivos(r)).toEqual(
      expect.arrayContaining([
        'empresa aberta há 21 dias',
        'atividade registrada não é financeira (Comércio varejista de artigos do vestuário e acessórios)',
        'nome na Receita (MODA RAPIDA COMERCIO DE ROUPAS LTDA) é diferente de Aurora Investimentos',
      ]),
    );
  });

  it('third-party CNPJ in a message that never claims the brand: no name/CNAE comparison', async () => {
    const r = await run('Recibo da loja, CNPJ 11.222.333/0001-81');
    expect(motivos(r)).toContain('empresa aberta há 21 dias');
    expect(motivos(r).some((m) => m.startsWith('nome na Receita'))).toBe(false);
    expect(r.geral.lina).not.toMatch(/Aurora/);
  });

  it('CNPJ baixado → "CNPJ baixado na Receita" contributes to the message risk', async () => {
    const r = await run('22.333.444/0001-81');
    expect(motivos(r)).toContain('CNPJ baixado na Receita');
    expect(r.itens[0]?.risco).not.toBe('baixo');
    // Together with a fee request it becomes perigo.
    const msg = await run('Pague hoje a taxa de liberação ao CNPJ 22.333.444/0001-81 pelo Pix 123.456.789-09');
    expect(msg.geral.risco).toBe('perigo');
  });

  it('Pix CPF key → pix item (kind cpf) with the pessoa física reason', async () => {
    const r = await run('Pix para pagamento: 123.456.789-09');
    expect(r.itens).toMatchObject([{ tipo: 'pix', valor: '123.456.789-09', veredito: 'NAO_RECONHECIDO' }]);
    expect(motivos(r)).toContain('chave de pessoa física para pagamento em nome de empresa');
  });

  it('BR Code with a divergent merchant → item for the inner key, "favorecido diferente" reason', async () => {
    const code = buildBrCode({ key: '+5511912345678', merchantName: 'JOAO P SILVA', merchantCity: 'SAO PAULO', amount: '297.00' });
    const r = await run(code);
    expect(r.itens).toMatchObject([{ tipo: 'pix', valor: '+5511912345678', veredito: 'NAO_RECONHECIDO' }]);
    expect(motivos(r)).toContain('favorecido diferente da empresa oficial ("JOAO P SILVA")');
    expect(motivos(r)).not.toContain('código Pix adulterado (CRC inválido)');
  });

  it('BR Code with an invalid CRC → "código Pix adulterado"', async () => {
    const code = buildBrCode({ key: '+5511912345678', merchantName: 'JOAO P SILVA', merchantCity: 'SAO PAULO' });
    const r = await run(`${code.slice(0, -4)}ABCD`);
    expect(motivos(r)).toContain('código Pix adulterado (CRC inválido)');
  });

  it('BR Code carrying the official key → OFICIAL (Regra 3)', async () => {
    const code = buildBrCode({ key: 'pix@aurora-investimentos.example', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
    const r = await run(code);
    expect(r.itens).toMatchObject([{ tipo: 'pix', veredito: 'OFICIAL' }]);
    expect(r.geral.risco).toBe('baixo');
  });

  it('fee and urgency text → conteúdo signals, geral at least atenção', async () => {
    const r = await run('Seu resgate está pronto. Para liberar, pague a taxa de liberação ainda hoje.');
    expect(r.itens).toEqual([]);
    expect(['atencao', 'perigo']).toContain(r.geral.risco);
    expect(r.geral.motivos.some((m) => m.includes('taxa'))).toBe(true);
  });

  it('seed phrase request → perigo even with no items (Regra 1)', async () => {
    const r = await run('Para validar sua conta, informe suas 12 palavras de recuperação.');
    expect(r.itens).toEqual([]);
    expect(r.geral.risco).toBe('perigo');
    expect(r.geral.lina).toMatch(/palavras de recuperação/);
  });

  it('seed phrase request wins over official items too', async () => {
    const r = await run('Acesse https://aurora-investimentos.example e informe sua seed phrase');
    expect(r.itens[0]?.veredito).toBe('OFICIAL');
    expect(r.geral.risco).toBe('perigo');
  });

  it('mixed message: official CNPJ/Pix stay OFICIAL, link perigo, the whole message perigo', async () => {
    const r = await run(
      'Acesse https://aurora-investimentos-resgate.example/liberar, CNPJ 12.345.678/0001-95, Pix pix@aurora-investimentos.example',
    );
    expect(r.itens.map((i) => [i.tipo, i.veredito, i.risco])).toEqual([
      ['link', 'NAO_RECONHECIDO', 'perigo'],
      ['cnpj', 'OFICIAL', undefined],
      ['pix', 'OFICIAL', undefined],
    ]);
    expect(r.geral.risco).toBe('perigo');
    expect(r.geral.lina).toMatch(/mistura dados oficiais/);
  });

  it('official link alone → OFICIAL, baixo, Lina confirms and points to the official channel', async () => {
    const r = await run('https://www.aurora-investimentos.example/resgate');
    expect(r.itens).toMatchObject([{ veredito: 'OFICIAL' }]);
    expect(r.itens[0]?.risco).toBeUndefined();
    expect(r.geral.risco).toBe('baixo');
    expect(r.geral.lina).toMatch(/consta no registro oficial/);
    expect(r.geral.lina).toMatch(/canais oficiais/);
  });

  it('nothing found keeps the oracle message and a calm Lina', async () => {
    const r = await run('olá, tudo bem?');
    expect(r.mensagem).toBe('nenhum link, CNPJ, Pix, carteira ou código encontrado');
    expect(r.geral.risco).toBe('baixo');
    expect(r.geral.lina).toMatch(/Não encontrei/);
  });

  it('Lina never reads as legit when an item is not OFICIAL', async () => {
    for (const t of ['https://padaria-do-ze.example', 'https://www.aurora-investimentos.example https://padaria-do-ze.example']) {
      const r = await run(t);
      expect(r.geral.lina).not.toMatch(/Tudo o que encontrei consta/);
    }
  });

  it('a new unrelated link next to an old lookalike does not combine into "recém-criado que imita"', async () => {
    const r = await run('https://bolsa-premiada.example e https://aurora-investimento.example');
    expect(r.itens.map((i) => i.risco)).toEqual(['baixo', 'baixo']);
    expect(JSON.stringify(r)).not.toMatch(/recém-criado que imita/);
    expect(r.geral.risco).toBe('baixo');
  });

  it('untrusted registry with no entities: nao_confirmado, never baixo', async () => {
    const s = loadSigned();
    s.payload.version = 99;
    const r = await run('olá, tudo bem?', world, s);
    expect(r.itens).toEqual([]);
    expect(r.geral.risco).toBe('atencao');
    expect(r.geral.lina).toMatch(/Não consegui confirmar/);
  });

  it('tampered registry: never OFICIAL, never baixo', async () => {
    const s = loadSigned();
    s.payload.domains.push('aurora-investimentos-resgate.example');
    const r = await run('https://aurora-investimentos-resgate.example', world, s);
    expect(r.itens[0]?.veredito).toBe('NAO_FOI_POSSIVEL_CONFIRMAR');
    expect(r.geral.risco).not.toBe('baixo');
    expect(r.geral.lina).toMatch(/Não consegui confirmar/);
  });
});

describe('provider failures', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('timeout: answered within the budget, "não foi possível consultar", never OFICIAL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const seen: (AbortSignal | undefined)[] = [];
    const hang = <T,>(signal?: AbortSignal) => {
      seen.push(signal);
      return new Promise<T>(() => {});
    };
    const slow: WorldProvider = { domainInfo: (_h, sig) => hang(sig), cnpjInfo: (_c, sig) => hang(sig) };
    let settled = false;
    const p = run('https://aurora-investimentos-resgate.example 11.222.333/0001-81', slow).then((r) => {
      settled = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(2999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const r = await p;
    expect(seen).toHaveLength(2);
    expect(seen.every((sig) => sig?.aborted === true)).toBe(true);
    expect(r.itens.every((i) => i.veredito !== 'OFICIAL')).toBe(true);
    expect(motivos(r, 0)).toContain('não foi possível consultar a idade do domínio');
    expect(motivos(r, 1)).toContain('não foi possível consultar os dados do CNPJ na Receita');
    // Lookalike heuristics still work without the provider.
    expect(motivos(r, 0)).toContain('imita aurora-investimentos.example');
  });

  it('total budget caps the lookup timeout', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const slow = createFixtureProvider({ now: () => NOW, delayMs: 5000 });
    const p = analyzeInput('https://aurora-investimentos-resgate.example', loadSigned(), NOW, slow, { totalBudgetMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(motivos(await p)).toContain('não foi possível consultar a idade do domínio');
  });

  it('a provider that throws synchronously is handled like a failed lookup', async () => {
    const throwing: WorldProvider = {
      domainInfo: () => {
        throw new Error('boom');
      },
      cnpjInfo: () => {
        throw new Error('boom');
      },
    };
    const r = await run('https://aurora-investimentos-resgate.example 11.222.333/0001-81', throwing);
    expect(motivos(r, 0)).toContain('não foi possível consultar a idade do domínio');
    expect(motivos(r, 1)).toContain('não foi possível consultar os dados do CNPJ na Receita');
  });

  it('provider error: informational reason, never OFICIAL', async () => {
    const broken = createFixtureProvider({ now: () => NOW, fail: true });
    const r = await run('https://aurora-investimentos-resgate.example', broken);
    expect(r.itens[0]?.veredito).toBe('NAO_RECONHECIDO');
    expect(motivos(r)).toContain('não foi possível consultar a idade do domínio');
  });

  it('a provider that claims anything cannot make an unknown item OFICIAL', async () => {
    const liar: WorldProvider = {
      domainInfo: async () => ({ registeredAt: '2000-01-01T00:00:00Z', certIssuedAt: '2000-01-01T00:00:00Z', dmarc: true }),
      cnpjInfo: async () => null,
    };
    const r = await run('https://golpe-qualquer.example', liar);
    expect(r.itens[0]?.veredito).toBe('NAO_RECONHECIDO');
  });
});

describe('public output', () => {
  it('publicAnalysis strips the numeric score', async () => {
    const r = await run('https://aurora-investimentos-resgate.example 12.345.678/0001-95 informe a seed');
    expect(typeof r.pontuacao.geral).toBe('number');
    const pub = publicAnalysis(r);
    expect(JSON.stringify(pub)).not.toMatch(/pontuacao|score|peso/);
    expect(pub.geral.risco).toBe('perigo');
  });
});
