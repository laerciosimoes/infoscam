import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../src/analyze';
import { deriveBrand } from '../src/analyzers/brand';
import { domainSignals } from '../src/analyzers/domain';
import { findKnownBrandImitation } from '../src/analyzers/known-brands';
import { createFixtureProvider } from '../src/providers/fixture';
import { brasilApiUrl, createLayeredProvider, createLiveProvider, parseBrasilApi, parseOpenCnpj, parseRdap, rdapUrl } from '../src/providers/live';
import { registryPayloadSchema } from '../src/registry/types';
import { scoreSignals } from '../src/risk/engine';
import { loadSigned, NOW } from './helpers';

const brand = deriveBrand(registryPayloadSchema.parse(loadSigned().payload));
const ids = (signals: { id: string }[]) => signals.map((s) => s.id);

describe('marcas conhecidas', () => {
  it.each([
    ['itau-regulariza.xyz', 'Itaú'],
    ['itauregulariza.com', 'Itaú'],
    ['1tau-desbloqueio.com', 'Itaú'],
    ['nubank-premio.com.br', 'Nubank'],
    ['bradesc0-seguranca.net', 'Bradesco'],
    ['caixa-fgts-saque.com', 'Caixa'],
    ['bb-atualizacao.online', 'Banco do Brasil'],
    ['receitafederal-restituicao.site', 'gov.br'],
    ['correios-taxa.com', 'Correios'],
  ])('%s → %s', (host, nome) => {
    expect(findKnownBrandImitation(host)?.nome ?? null).toBe(nome);
  });

  it.each([
    'itau.com.br',
    'nubank.com.br',
    'bb.com.br',
    'caixa.gov.br',
    'meu.gov.br',
    'caixadeferramentas.com.br',
    'caixa-presentes.com.br',
    'itaunense.com.br',
    'padaria-do-ze.example',
    'aurora-investimentos.example',
    'bbc.co.uk',
    '192.168.0.1',
  ])('não marca %s', (host) => {
    expect(findKnownBrandImitation(host)).toBeNull();
  });

  it('vira sinal decisivo de atenção, e perigo com domínio recém-criado', () => {
    const sinais = domainSignals('itau-regulariza.xyz', null, brand, NOW);
    expect(ids(sinais)).toContain('dominio_imita_marca');
    expect(scoreSignals(sinais).risco).toBe('atencao');
    const novo = domainSignals(
      'itau-regulariza.xyz',
      { registeredAt: new Date(NOW.getTime() - 3 * 86_400_000).toISOString(), certIssuedAt: null, dmarc: null },
      brand,
      NOW,
    );
    expect(scoreSignals(novo).risco).toBe('perigo');
  });

  it('não duplica o sinal quando o domínio já imita a marca do registro', () => {
    expect(ids(domainSignals('aurora-suporte.xyz', null, brand, NOW))).not.toContain('dominio_imita_marca');
  });
});

describe('consultas reais (RDAP e BrasilAPI)', () => {
  it('monta URLs só com host ou CNPJ válidos, nunca para domínios reservados', () => {
    expect(rdapUrl('nubank.com.br')).toBe('https://rdap.registro.br/domain/nubank.com.br');
    expect(rdapUrl('google.com')).toBe('https://rdap.org/domain/google.com');
    expect(rdapUrl('aurora-investimentos.example')).toBeNull();
    expect(rdapUrl('evil.com/../x')).toBeNull();
    expect(rdapUrl('127.0.0.1')).toBeNull();
    expect(brasilApiUrl('18236120000158')).toBe('https://brasilapi.com.br/api/cnpj/v1/18236120000158');
    expect(brasilApiUrl('12ABC34501DE35')).toBeNull();
  });

  it('lê a data de registro do RDAP', () => {
    expect(parseRdap({ events: [{ eventAction: 'registration', eventDate: '2013-11-20T17:48:34Z' }] })).toEqual({
      registeredAt: '2013-11-20T17:48:34.000Z',
      certIssuedAt: null,
      dmarc: null,
    });
    expect(parseRdap({ events: [] })).toBeNull();
    expect(parseRdap('lixo')).toBeNull();
  });

  it('lê os dados da Receita da BrasilAPI', () => {
    const info = parseBrasilApi('18236120000158', {
      razao_social: 'NU PAGAMENTOS S.A. - INSTITUICAO DE PAGAMENTO',
      nome_fantasia: '',
      descricao_situacao_cadastral: 'ATIVA',
      data_inicio_atividade: '2013-06-04',
      cnae_fiscal: 6619399,
      cnae_fiscal_descricao: 'Outras atividades auxiliares dos serviços financeiros',
    });
    expect(info).toMatchObject({ situacao: 'ATIVA', nomeFantasia: null, abertura: '2013-06-04T00:00:00.000Z', cnae: { codigo: '6619399' } });
    expect(parseBrasilApi('18236120000158', { razao_social: 'X' })).toBeNull();
  });

  it('usa cache para respostas definitivas e não para erros passageiros', async () => {
    let calls = 0;
    let status = 200;
    const fakeFetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }] }), { status });
    }) as unknown as typeof fetch;
    const p = createLiveProvider({ fetch: fakeFetch });
    await p.domainInfo('exemplo-real.com');
    await p.domainInfo('exemplo-real.com');
    expect(calls).toBe(1);
    status = 503;
    expect(await p.domainInfo('outro-real.com')).toBeNull();
    status = 200;
    expect((await p.domainInfo('outro-real.com'))?.registeredAt).toBe('2020-01-01T00:00:00.000Z');
    expect(calls).toBe(3);
  });

  it('o mundo fictício responde primeiro e o real só completa o que falta', async () => {
    const urls: string[] = [];
    const fakeFetch = (async (url: string) => {
      urls.push(url);
      return new Response('{}', { status: 404 });
    }) as unknown as typeof fetch;
    const p = createLayeredProvider(createFixtureProvider(), createLiveProvider({ fetch: fakeFetch }));
    expect(await p.domainInfo('aurora-investimentos.example')).not.toBeNull();
    expect(await p.domainInfo('nao-existe-de-verdade.com')).toBeNull();
    expect(urls).toEqual(['https://rdap.org/domain/nao-existe-de-verdade.com']);
  });

  it('cai para a OpenCNPJ quando a BrasilAPI recusa, e manda User-Agent do app', async () => {
    const vistos: { url: string; ua: string | null }[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      vistos.push({ url, ua: new Headers(init?.headers).get('user-agent') });
      if (url.includes('brasilapi')) return new Response('Too Many Requests', { status: 429 });
      return new Response(
        JSON.stringify({
          razao_social: 'NU PAGAMENTOS S.A.',
          nome_fantasia: '',
          situacao_cadastral: 'Ativa',
          data_inicio_atividade: '2013-06-04',
          cnae_principal: '6619399',
          cnaes: [{ codigo: '6619399', descricao: 'Serviços financeiros', is_principal: true }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const info = await createLiveProvider({ fetch: fakeFetch }).cnpjInfo('18236120000158');
    expect(info).toMatchObject({ situacao: 'ATIVA', cnae: { codigo: '6619399', descricao: 'Serviços financeiros' } });
    expect(vistos.map((v) => v.url)).toEqual([
      'https://brasilapi.com.br/api/cnpj/v1/18236120000158',
      'https://api.opencnpj.org/18236120000158',
    ]);
    expect(vistos.every((v) => v.ua?.startsWith('InfoScam/'))).toBe(true);
    expect(parseOpenCnpj('18236120000158', null)).toBeNull();
  });

  it('pergunta também à OpenCNPJ quando a BrasilAPI demora, e fica com a primeira resposta válida', async () => {
    const fakeFetch = ((url: string) => {
      if (url.includes('brasilapi')) return new Promise<Response>(() => {}); // never answers
      return Promise.resolve(
        new Response(
          JSON.stringify({
            razao_social: 'NU PAGAMENTOS S.A.',
            nome_fantasia: '',
            situacao_cadastral: 'Ativa',
            data_inicio_atividade: '2013-06-04',
            cnae_principal: '6619399',
            cnaes: [],
          }),
          { status: 200 },
        ),
      );
    }) as unknown as typeof fetch;
    const t0 = Date.now();
    const info = await createLiveProvider({ fetch: fakeFetch, hedgeMs: 20 }).cnpjInfo('18236120000158');
    expect(info?.fonte).toBe('Receita Federal via OpenCNPJ');
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('não pergunta à OpenCNPJ quando a BrasilAPI responde rápido', async () => {
    const urls: string[] = [];
    const fakeFetch = (async (url: string) => {
      urls.push(url);
      return new Response(
        JSON.stringify({
          razao_social: 'NU PAGAMENTOS S.A.',
          descricao_situacao_cadastral: 'ATIVA',
          data_inicio_atividade: '2013-06-04',
          cnae_fiscal: 6619399,
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const info = await createLiveProvider({ fetch: fakeFetch }).cnpjInfo('18236120000158');
    expect(info?.fonte).toBe('Receita Federal via BrasilAPI');
    expect(urls).toEqual(['https://brasilapi.com.br/api/cnpj/v1/18236120000158']);
  });
});

describe('origem da consulta no resultado', () => {
  it('mostra quem respondeu e o que disse sobre o link e o CNPJ reais', async () => {
    const fakeFetch = (async (url: string) => {
      if (url.includes('rdap')) {
        return new Response(JSON.stringify({ events: [{ eventAction: 'registration', eventDate: '2013-11-20T17:48:34Z' }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          razao_social: 'NU PAGAMENTOS S.A.',
          nome_fantasia: '',
          descricao_situacao_cadastral: 'ATIVA',
          data_inicio_atividade: '2013-06-04',
          cnae_fiscal: 6619399,
          cnae_fiscal_descricao: 'Serviços financeiros',
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const provider = createLayeredProvider(createFixtureProvider(), createLiveProvider({ fetch: fakeFetch }));
    const r = await analyzeInput('https://www.nubank.com.br CNPJ 18.236.120/0001-58', loadSigned(), NOW, provider);
    const link = r.itens.find((i) => i.tipo === 'link');
    const cnpj = r.itens.find((i) => i.tipo === 'cnpj');
    expect(link?.consulta).toEqual({ fonte: 'RDAP do registro.br', resumo: 'domínio registrado em 20/11/2013' });
    expect(cnpj?.consulta).toEqual({ fonte: 'Receita Federal via BrasilAPI', resumo: 'NU PAGAMENTOS S.A. · ATIVA · aberta em 04/06/2013' });
  });

  it('marca o que veio do mundo de demonstração', async () => {
    const r = await analyzeInput('CNPJ 12.345.678/0001-00 https://aurora-investimentos-resgate.example', loadSigned(), NOW, createFixtureProvider({ now: () => NOW }));
    const fontes = r.itens.map((i) => i.consulta?.fonte).filter(Boolean);
    expect(fontes.length).toBeGreaterThan(0);
    expect(fontes.every((f) => f === 'mundo fictício da demo')).toBe(true);
  });
});

describe('fonte na visão do analista', () => {
  it('dados de domínio e CNPJ reais citam o RDAP e a Receita, não o mundo fictício', async () => {
    const { investigate } = await import('../src/investigate');
    const fakeFetch = (async (url: string) => {
      if (url.includes('rdap')) {
        return new Response(JSON.stringify({ events: [{ eventAction: 'registration', eventDate: '2010-02-01T00:00:00Z' }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          razao_social: 'NU PAGAMENTOS S.A.',
          descricao_situacao_cadastral: 'ATIVA',
          data_inicio_atividade: '2013-06-04',
          cnae_fiscal: 6619399,
          cnae_fiscal_descricao: 'Serviços financeiros',
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const provider = createLayeredProvider(createFixtureProvider(), createLiveProvider({ fetch: fakeFetch }));
    const { resultado } = await investigate({ url: 'https://www.nubank.com.br', cnpj: '18.236.120/0001-58' }, loadSigned(), NOW, provider);
    const achados = resultado.etapas.flatMap((e) => e.achados);
    expect(achados.find((a) => a.texto.startsWith('domínio registrado há'))?.fonte).toBe('RDAP do registro.br');
    expect(achados.find((a) => a.texto.startsWith('razão social'))?.fonte).toBe('Receita Federal via BrasilAPI');
    expect(achados.some((a) => a.fonte === 'mundo fictício da demo')).toBe(false);
  });
});

describe('aviso de dados fictícios', () => {
  const vazio = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;
  const world = () => createLayeredProvider(createFixtureProvider({ now: () => NOW }), createLiveProvider({ fetch: vazio }));

  it.each([
    'https://www.aurora-investimentos.example/resgate',
    'CNPJ 12.345.678/0001-95',
    'IS-C-2026-001',
    'Aqui é a Aurora Investimentos, pague hoje',
    'CNPJ 44.555.666/0001-81',
  ])('marca %s como dado fictício', async (texto) => {
    expect((await analyzeInput(texto, loadSigned(), NOW, world())).ficticio).toBe(true);
  });

  it.each(['https://www.nubank.com.br', 'CNPJ 18.236.120/0001-58', 'https://itau-regulariza.xyz/login', 'olá, tudo bem?'])(
    'não marca %s',
    async (texto) => {
      expect((await analyzeInput(texto, loadSigned(), NOW, world())).ficticio).toBeUndefined();
    },
  );
});
