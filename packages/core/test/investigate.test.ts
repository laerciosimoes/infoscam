import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditHash,
  cnpjDigitosInvalidos,
  compareOwnership,
  createFixtureProvider,
  FixedWindowCounter,
  investigate,
  LIMITES,
  maskCnpjInput,
  maskTelefoneInput,
  MAX_CAMPO_CHARS,
  MSG_CAMPO_LONGO,
  MSG_CAMPO_VAZIO,
  MSG_CORPO_GRANDE,
  MSG_SO_TELEFONE,
  NOTA_TELEFONE,
  laudoCanonico,
  maskChavePix,
  newJobId,
  parseInvestigacaoRequest,
  sentinelObservation,
  severidadeDoSinal,
  TITULO_CONSISTENTE,
  TITULO_DIVERGENTE,
  TITULO_NAO_COMPARAVEL,
  FONTE_MUNDO,
  type EstadoTitularidade,
  type EstadoVeredito,
  type InvestigacaoEntrada,
} from '../src/index';
import { loadSigned, NOW } from './helpers';

const world = createFixtureProvider({ now: () => NOW });
const run = (e: InvestigacaoEntrada, signed = loadSigned()) => investigate(e, signed, NOW, world);

interface Cenario {
  id: string;
  titulo: string;
  entrada: InvestigacaoEntrada;
  esperado: { estado: EstadoVeredito; titularidade: EstadoTitularidade };
}

const dir = resolve(__dirname, '../../../fixtures/casos/investigacoes');
const cenarios: Cenario[] = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => ({ id: f.replace(/\.json$/, ''), ...JSON.parse(readFileSync(resolve(dir, f), 'utf8')) }));
const cenario = (id: string) => cenarios.find((c) => c.id.endsWith(id))!;

/** Every key anywhere in a JSON value. */
function keys(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      keys(x, out);
    }
  }
  return out;
}

describe('investigation scenarios (fixtures/casos/investigacoes, also the page buttons)', () => {
  it('has the 3 scenarios (the page tints each button by its expected verdict)', () => {
    expect(cenarios.map((c) => c.esperado.estado)).toEqual(['perigo', 'OFICIAL', 'atencao']);
  });

  for (const c of cenarios) {
    it(`${c.id}: ${c.esperado.estado}, titularidade ${c.esperado.titularidade}`, async () => {
      const { resultado } = await run(c.entrada);
      expect(resultado.veredito.estado).toBe(c.esperado.estado);
      expect(resultado.titularidade.estado).toBe(c.esperado.titularidade);
    });
  }

  it('golpe: perigo, DIVERGÊNCIA, recipient is a PF with a masked document, both cards present', async () => {
    const { resultado: r } = await run(cenario('golpe').entrada);
    expect(r.veredito).toMatchObject({ estado: 'perigo', rotulo: 'PERIGO' });
    expect(r.titularidade.titulo).toBe(TITULO_DIVERGENTE);
    expect(r.destinatario).toMatchObject({ pessoa: 'PF', documento: '***.***.***-09', tipoChave: 'CPF', nome: 'JOAO P SILVA' });
    expect(JSON.stringify(r)).not.toContain('123.456.789-09');
    expect(r.declarado).toMatchObject({ cnpj: '44.555.666/0001-81', situacao: 'INAPTA', razaoSocial: 'SOLUCOES DIGITAIS RS LTDA' });
    expect(r.evidencias.length).toBeGreaterThan(3);
    expect(r.evidencias[0]?.severidade).toBe('Crítica');
    expect(r.auditoria.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('legítimo: OFICIAL and TITULARIDADE CONSISTENTE', async () => {
    const { resultado: r } = await run(cenario('legitimo').entrada);
    expect(r.veredito).toMatchObject({ estado: 'OFICIAL', risco: 'baixo' });
    expect(r.titularidade.titulo).toBe(TITULO_CONSISTENTE);
    expect(r.destinatario).toMatchObject({ pessoa: 'PJ', oficial: true, documento: '12.***.***/****-95' });
    expect(r.etapas.every((e) => e.status === 'ok')).toBe(true);
  });

  it('gateway: at least atenção; DIVERGÊNCIA names the other company', async () => {
    const { resultado: r } = await run(cenario('suspeito').entrada);
    expect(['atencao', 'perigo']).toContain(r.veredito.estado);
    expect(r.titularidade.estado).toBe('divergente');
    expect(r.titularidade.motivo).toContain('PAGFACIL INSTITUICAO DE PAGAMENTO S.A.');
    expect(r.destinatario).toMatchObject({ pessoa: 'PJ', nome: 'PAGFACIL INSTITUICAO DE PAGAMENTO S.A.' });
  });

  it('steps are the 5 real pipeline stages, in order, each finding labelled with its source', async () => {
    const { resultado: r } = await run(cenario('golpe').entrada);
    expect(r.etapas.map((e) => e.id)).toEqual(['registro', 'dominio', 'receita', 'pix', 'titularidade']);
    for (const e of r.etapas) for (const a of e.achados) expect(a.fonte.length).toBeGreaterThan(0);
    const receita = r.etapas.find((e) => e.id === 'receita')!;
    expect(receita.achados.some((a) => a.fonte === FONTE_MUNDO && a.texto.includes('INAPTA'))).toBe(true);
    const texto = JSON.stringify(r);
    expect(texto).not.toMatch(/Ollama|DICT|crawler|Homologado/i);
  });
});

describe('investigation I/O matrix', () => {
  it('only CNPJ: Receita step with findings; titularidade "não foi possível comparar"', async () => {
    const { resultado: r } = await run({ cnpj: '11.222.333/0001-81' });
    const receita = r.etapas.find((e) => e.id === 'receita')!;
    expect(receita.achados.length).toBeGreaterThan(0);
    expect(receita.achados.some((a) => a.texto.includes('MODA RAPIDA'))).toBe(true);
    expect(r.titularidade).toMatchObject({ estado: 'nao_comparavel', titulo: TITULO_NAO_COMPARAVEL });
    expect(r.destinatario).toBeNull();
    expect(r.etapas.find((e) => e.id === 'pix')?.status).toBe('sem_dados');
  });

  it('invalid CNPJ: the form flags it, the API flags it, never OFICIAL', async () => {
    expect(cnpjDigitosInvalidos('12.345.678/0001-00')).toBe(true);
    expect(cnpjDigitosInvalidos('12.345.678/0001-95')).toBe(false);
    expect(cnpjDigitosInvalidos('12.345')).toBe(false);
    const legit = cenario('legitimo').entrada;
    const { resultado: r } = await run({ ...legit, cnpj: '12.345.678/0001-00' });
    expect(r.veredito.estado).not.toBe('OFICIAL');
    expect(r.declarado).toMatchObject({ valido: false });
    expect(r.evidencias.some((e) => e.justificativa === 'CNPJ inválido')).toBe(true);
  });

  it('empty form: 400 "informe ao menos um campo"', () => {
    expect(parseInvestigacaoRequest('{}')).toEqual({ ok: false, erro: MSG_CAMPO_VAZIO, status: 400 });
    expect(parseInvestigacaoRequest('{"url":"  ","cnpj":""}')).toEqual({ ok: false, erro: MSG_CAMPO_VAZIO, status: 400 });
    expect(parseInvestigacaoRequest('[]')).toMatchObject({ ok: false, status: 400 });
    expect(parseInvestigacaoRequest('{"url": 3}')).toMatchObject({ ok: false, status: 400 });
    expect(parseInvestigacaoRequest('{"telefone":"(11) 91234-5678"}')).toEqual({ ok: false, erro: MSG_SO_TELEFONE, status: 400 });
  });

  it('oversized field: 400 with a Portuguese message; oversized body: 413', () => {
    const big = 'a'.repeat(MAX_CAMPO_CHARS + 1);
    expect(parseInvestigacaoRequest(JSON.stringify({ url: big }))).toEqual({ ok: false, erro: MSG_CAMPO_LONGO, status: 400 });
    expect(parseInvestigacaoRequest(JSON.stringify({ url: 'a'.repeat(MAX_CAMPO_CHARS) }))).toMatchObject({ ok: true });
    // 4 fields of 2,000 multibyte chars fit under the 32 KiB cap.
    const multi = 'ção'.repeat(666);
    expect(parseInvestigacaoRequest(JSON.stringify({ url: multi, cnpj: multi, pix: multi, telefone: multi }))).toMatchObject({ ok: true });
    const huge = JSON.stringify({ url: 'a', extra: 'x'.repeat(33 * 1024) });
    expect(parseInvestigacaoRequest(huge)).toEqual({ ok: false, erro: MSG_CORPO_GRANDE, status: 413 });
  });

  it('untrusted registry: NAO_FOI_POSSIVEL_CONFIRMAR, no OFICIAL, Sentinel sees registro_nao_confiavel', async () => {
    const signed = loadSigned();
    signed.payload.version = 99; // breaks the signature
    const { resultado: r, analise } = await run(cenario('legitimo').entrada, signed);
    expect(r.veredito.estado).toBe('NAO_FOI_POSSIVEL_CONFIRMAR');
    expect(r.veredito.risco).not.toBe('baixo');
    expect(r.destinatario?.oficial).toBe(false);
    expect(r.declarado?.oficial).toBe(false);
    expect(r.auditoria.registro.assinaturaValida).toBe(false);
    expect(r.etapas[0]).toMatchObject({ id: 'registro', status: 'alerta' });
    expect(analise.itens.every((i) => i.veredito !== 'OFICIAL')).toBe(true);
    expect(sentinelObservation(analise).tipo).toBe('registro_nao_confiavel');
  });

  it('over limit: /api/investigar has its own 20/min per IP and 600/min global limits', () => {
    expect(LIMITES['/api/investigar']).toEqual({ rota: '/api/investigar', porIp: 20, global: 600 });
    const c = new FixedWindowCounter();
    const t = NOW.getTime();
    for (let i = 0; i < 20; i++) expect(c.hit('ip', 20, 60_000, t + i).success).toBe(true);
    expect(c.hit('ip', 20, 60_000, t + 30).success).toBe(false);
  });

  it('no score leak: no pontuacao, weight, score or confidence key in any response', async () => {
    for (const c of cenarios) {
      const { resultado } = await run(c.entrada);
      const k = keys(resultado);
      for (const bad of ['pontuacao', 'peso', 'score', 'weight', 'sinais', 'confianca', 'indiceConfianca']) expect(k.has(bad)).toBe(false);
      expect(JSON.stringify(resultado)).not.toMatch(/pontuacao|"peso"|score/i);
    }
  });

  it('phone is never analyzed and never affects the risk', async () => {
    const e = cenario('golpe').entrada;
    const a = (await run({ ...e, telefone: '(11) 91234-5678' })).resultado;
    const b = (await run({ ...e, telefone: undefined })).resultado;
    expect(a.veredito).toEqual(b.veredito);
    expect(a.evidencias).toEqual(b.evidencias);
    expect(a.telefone).toEqual({ informado: true, nota: NOTA_TELEFONE });
    expect(b.telefone.informado).toBe(false);
    expect(JSON.stringify(a)).not.toContain('91234');

  });
});

describe('audit card', () => {
  it('SHA-256 over the canonical result without the hash field; tampering changes it', async () => {
    const { resultado: r } = await investigate(cenario('golpe').entrada, loadSigned(), NOW, world, { jobId: () => 'IS-INV-abcd1234' });
    expect(auditHash(r)).toBe(r.auditoria.sha256);
    expect(auditHash({ ...r, veredito: { ...r.veredito, estado: 'baixo' } })).not.toBe(r.auditoria.sha256);
    expect(r.auditoria).toMatchObject({ emitidoEm: '2026-12-01T12:00:00.000Z', jobId: 'IS-INV-abcd1234' });
    expect(r.auditoria.registro).toMatchObject({ versao: 3, kid: 'is-demo-2026-12', assinaturaValida: true });
    // Same input, same moment, same job id → same hash (deterministic).
    const again = await investigate(cenario('golpe').entrada, loadSigned(), NOW, world, { jobId: () => 'IS-INV-abcd1234' });
    expect(again.resultado.auditoria.sha256).toBe(r.auditoria.sha256);
  });

  it('job id is IS-INV- plus 8 base36 chars', () => {
    for (let i = 0; i < 20; i++) expect(newJobId()).toMatch(/^IS-INV-[0-9a-z]{8}$/);
  });
});

describe('titularidade rules', () => {
  const decl = { cnpj: '12345678000195', razaoSocial: 'AURORA INVESTIMENTOS S.A.', nomeFantasia: 'AURORA INVESTIMENTOS' };

  it('PF recipient → divergent', () => {
    expect(compareOwnership(decl, { pessoa: 'PF', cnpj: null, nome: 'JOAO' }).estado).toBe('divergente');
  });

  it('PJ with another CNPJ → divergent; same CNPJ → consistent', () => {
    expect(compareOwnership(decl, { pessoa: 'PJ', cnpj: '55666777000181', nome: 'PAGFACIL' }).estado).toBe('divergente');
    expect(compareOwnership(decl, { pessoa: 'PJ', cnpj: '12345678000195', nome: null }).estado).toBe('consistente');
  });

  it('name-only recipient: case- and accent-insensitive comparison with the razão social', () => {
    expect(compareOwnership(decl, { pessoa: 'indeterminado', cnpj: null, nome: 'aurora investimentos sa' }).estado).toBe('consistente');
    expect(compareOwnership({ ...decl, razaoSocial: 'AURÓRA INVESTIMENTOS LTDA' }, { pessoa: 'indeterminado', cnpj: null, nome: 'Aurora Investimentos' }).estado).toBe(
      'consistente',
    );
    expect(compareOwnership(decl, { pessoa: 'indeterminado', cnpj: null, nome: 'LOJA DO ZE' }).estado).toBe('divergente');
  });

  it('a missing side → não foi possível comparar', () => {
    expect(compareOwnership(null, { pessoa: 'PF', cnpj: null, nome: null }).estado).toBe('nao_comparavel');
    expect(compareOwnership(decl, null).estado).toBe('nao_comparavel');
    expect(compareOwnership({ cnpj: '99999999000191', razaoSocial: null }, { pessoa: 'indeterminado', cnpj: null, nome: 'X LTDA' }).estado).toBe(
      'nao_comparavel',
    );
  });

  it('CPF key typed alone in the Pix field → PF recipient, divergent from the declared CNPJ', async () => {
    const { resultado: r } = await run({ cnpj: '12.345.678/0001-95', pix: '123.456.789-09' });
    expect(r.destinatario).toMatchObject({ pessoa: 'PF', documento: '***.***.***-09' });
    expect(r.titularidade.estado).toBe('divergente');
    expect(r.veredito.estado).not.toBe('OFICIAL');
  });

  it('official e-mail key typed alone → the registry company, consistent and OFICIAL', async () => {
    const { resultado: r } = await run({ cnpj: '12.345.678/0001-95', pix: 'pix@aurora-investimentos.example' });
    expect(r.destinatario).toMatchObject({ pessoa: 'PJ', oficial: true, dominio: 'aurora-investimentos.example' });
    expect(r.titularidade.estado).toBe('consistente');
    expect(r.veredito.estado).toBe('OFICIAL');
  });
});

describe('evidence severity and form masks', () => {
  it('severity comes from the band each signal forces alone', () => {
    expect(severidadeDoSinal({ peso: 25, decisivo: 'perigo' })).toBe('Crítica');
    expect(severidadeDoSinal({ peso: 15, decisivo: 'atencao' })).toBe('Alta');
    expect(severidadeDoSinal({ peso: 10 })).toBe('Média');
    expect(severidadeDoSinal({ peso: 0 })).toBe('Baixa');
  });

  it('masks CNPJ and phone progressively', () => {
    expect(maskCnpjInput('12345678000195')).toBe('12.345.678/0001-95');
    expect(maskCnpjInput('12.345')).toBe('12.345');
    expect(maskTelefoneInput('11912345678')).toBe('(11) 91234-5678');
    expect(maskTelefoneInput('1112345678')).toBe('(11) 1234-5678');
    expect(maskTelefoneInput('11')).toBe('(11');
    expect(maskTelefoneInput('+55 11 91234-5678')).toBe('(11) 91234-5678');
    expect(maskTelefoneInput('0 11 91234-5678')).toBe('(11) 91234-5678');
  });
});

describe('review fixes', () => {
  it('golpe and suspeito: step statuses and the Titularidade Pix row severity', async () => {
    const g = (await run(cenario('golpe').entrada)).resultado;
    for (const id of ['dominio', 'receita', 'pix', 'titularidade']) expect(g.etapas.find((e) => e.id === id)?.status).toBe('alerta');
    expect(g.evidencias).toContainEqual(expect.objectContaining({ categoria: 'Titularidade Pix', severidade: 'Crítica' }));
    const s = (await run(cenario('suspeito').entrada)).resultado;
    expect(s.etapas.find((e) => e.id === 'titularidade')?.status).toBe('alerta');
    expect(s.evidencias).toContainEqual(expect.objectContaining({ categoria: 'Titularidade Pix', severidade: 'Alta' }));
  });

  it('divergence to a pessoa física floors the band at perigo (analyst view only)', async () => {
    const { resultado: r, analise } = await run({ cnpj: '12.345.678/0001-95', pix: '123.456.789-09' });
    expect(analise.geral.risco).toBe('atencao'); // the engine itself is unchanged
    expect(r.veredito).toMatchObject({ estado: 'perigo', risco: 'perigo' });
    expect(r.evidencias[0]).toMatchObject({ categoria: 'Titularidade Pix', severidade: 'Crítica' });
    expect(r.lina).toMatch(/Pare|não pague/i);
  });

  it('divergence to another company floors the band at atenção and blocks OFICIAL', async () => {
    const { resultado: r } = await run({ cnpj: '12.345.678/0001-95', pix: '55.666.777/0001-81' });
    expect(r.titularidade.estado).toBe('divergente');
    expect(['atencao', 'perigo']).toContain(r.veredito.estado);
  });

  it('official URL without a CNPJ: the registry company is the declared side', async () => {
    const { resultado: r } = await run({ url: 'https://aurora-investimentos.example', pix: 'pix@aurora-investimentos.example' });
    expect(r.declarado).toMatchObject({ cnpj: '12.345.678/0001-95', oficial: true, razaoSocial: 'AURORA INVESTIMENTOS S.A.' });
    expect(r.titularidade.estado).toBe('consistente');
    expect(r.veredito.estado).toBe('OFICIAL');
  });

  it('a valid CNPJ absent from the Receita base: Alta finding, receita step alerta', async () => {
    const { resultado: r } = await run({ cnpj: '99.999.999/0001-91' });
    const receita = r.etapas.find((e) => e.id === 'receita')!;
    expect(receita.status).toBe('alerta');
    expect(receita.achados).toContainEqual(
      expect.objectContaining({ texto: 'CNPJ anunciado não encontrado na Receita Federal nem no mundo fictício da demo', severidade: 'Alta' }),
    );
  });

  it('an invalid declared CNPJ equal to the Pix key is not comparable', async () => {
    const { resultado: r } = await run({ cnpj: '11.222.333/0001-00', pix: '00020126360014br.gov.bcb.pix0114112223330001005204000053039865406189.905802BR5911LOJA X6009SAO PAULO62070503***6304ABCD' });
    expect(r.titularidade.estado).toBe('nao_comparavel');
    expect(compareOwnership({ cnpj: '11222333000100', razaoSocial: null, valido: false }, { pessoa: 'PJ', cnpj: '11222333000100', nome: null }).estado).toBe(
      'nao_comparavel',
    );
  });

  it('a Pix CNPJ key with bad check digits is reported; extra keys are flagged', async () => {
    const bad = (await run({ pix: '12.345.678/0001-00' })).resultado;
    expect(bad.etapas.find((e) => e.id === 'pix')?.achados.map((a) => a.texto)).toContain('chave CNPJ com dígitos verificadores inválidos');
    const two = (await run({ pix: 'pix@aurora-investimentos.example ou 123.456.789-09' })).resultado;
    expect(two.etapas.find((e) => e.id === 'pix')?.achados.map((a) => a.texto)).toContain('mais de uma chave; só a primeira foi cruzada');
  });

  it('official key maps to the declared CNPJ when it is one of the registry CNPJs', async () => {
    const { resultado: r } = await run({ cnpj: '12.345.678/0001-95', pix: '+5511987654321' });
    expect(r.destinatario).toMatchObject({ documento: '12.***.***/****-95', oficial: true });
  });

  it('phone and random Pix keys are masked in the findings', async () => {
    expect(maskChavePix('+5511987654321')).toBe('+5511*******21');
    expect(maskChavePix('688c4b81-1d8b-45c2-96cb-97ab33a94490')).toBe('688c…4490');
    const { resultado: r } = await run({ pix: '+5511987654321' });
    expect(JSON.stringify(r)).not.toContain('987654321');
    const evp = (await run({ pix: '688c4b81-1d8b-45c2-96cb-97ab33a94490' })).resultado;
    expect(JSON.stringify(evp)).not.toContain('1d8b-45c2');
  });

  it('expired but validly signed registry → NAO_FOI_POSSIVEL_CONFIRMAR, signature valid, out of validity', async () => {
    const later = new Date('2027-01-15T12:00:00Z');
    const { resultado: r } = await investigate(cenario('legitimo').entrada, loadSigned(), later, createFixtureProvider({ now: () => later }));
    expect(r.veredito.estado).toBe('NAO_FOI_POSSIVEL_CONFIRMAR');
    expect(r.auditoria.registro).toMatchObject({ assinaturaValida: true, dentroDaValidade: false });
    expect(r.etapas[0]?.achados[0]?.texto).toBe('registro oficial fora da validade');
  });

  it('domain facts: an old fixture domain with DMARC shows age, TLS and DMARC from the fictional world', async () => {
    const { resultado: r } = await run({ url: 'https://padaria-do-ze.example' });
    const achados = r.etapas.find((e) => e.id === 'dominio')!.achados;
    for (const prefix of ['domínio registrado há', 'certificado TLS emitido há', 'política DMARC publicada']) {
      expect(achados).toContainEqual(expect.objectContaining({ fonte: FONTE_MUNDO, texto: expect.stringContaining(prefix) }));
    }
  });

  it('laudoCanonico is exactly what the hash covers', async () => {
    const { resultado: r } = await run(cenario('golpe').entrada);
    expect(laudoCanonico(JSON.parse(JSON.stringify(r)))).toBe(laudoCanonico(r));
    expect(laudoCanonico(r)).not.toContain('"sha256"');
    expect(auditHash(r)).toBe(r.auditoria.sha256);
  });
});
