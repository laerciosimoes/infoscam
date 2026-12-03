import { describe, expect, it } from 'vitest';
import { deriveBrand, mentionsBrand, namesMatch, normalizeCompanyName, NO_BRAND } from '../src/analyzers/brand';
import { buildBrCode, crc16, parseBrCode, parseTlv, sanitizeMerchantName, scanBrCode } from '../src/analyzers/brcode';
import { cnpjSignals } from '../src/analyzers/cnpj';
import { decodePunycode, domainSignals, editDistance, findLookalike, skeleton } from '../src/analyzers/domain';
import { pixSignals } from '../src/analyzers/pix';
import { textSignals } from '../src/analyzers/text';
import { extractEntities } from '../src/detect/extract';
import { isValidCpf } from '../src/detect/normalize';
import type { CnpjInfo, DomainInfo } from '../src/providers/types';
import { registryPayloadSchema } from '../src/registry/types';
import { loadSigned, NOW } from './helpers';

const brand = deriveBrand(registryPayloadSchema.parse(loadSigned().payload));
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const ids = (signals: { id: string }[]) => signals.map((s) => s.id);

describe('brand', () => {
  it('derives name, distinctive tokens and official labels from the registry', () => {
    expect(brand.displayName).toBe('Aurora Investimentos');
    expect(brand.normalizedName).toBe('AURORA INVESTIMENTOS');
    expect(brand.tokens).toEqual(['aurora']);
    expect(brand.domains).toEqual([
      { domain: 'aurora-investimentos.example', label: 'aurora-investimentos' },
      { domain: 'aurora-ri.example', label: 'aurora-ri' },
    ]);
  });

  it('normalizes company names and accepts the 25-char Pix truncation', () => {
    expect(normalizeCompanyName('Aurora Investimentos S.A. (fictícia)')).toBe('AURORA INVESTIMENTOS');
    expect(normalizeCompanyName('AURORA INVESTIMENTOS S/A')).toBe('AURORA INVESTIMENTOS');
    expect(namesMatch('AURORA INVESTIMENTOS SA', brand)).toBe(true);
    expect(namesMatch('AURORA INVESTIM', brand)).toBe(true);
    expect(namesMatch('AURORA', brand)).toBe(false);
    expect(namesMatch('JOAO P SILVA', brand)).toBe(false);
    expect(namesMatch('AURORA INVESTIMENTOS', NO_BRAND)).toBe(false);
  });
});

describe('BR Code (EMV TLV + CRC16-CCITT)', () => {
  it('computes CRC16-CCITT-FALSE (check value of "123456789" is 29B1)', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('parses TLV and rejects truncated/malformed sequences', () => {
    expect(parseTlv('0002010102AB')).toEqual([
      { id: '00', value: '01' },
      { id: '01', value: 'AB' },
    ]);
    expect(parseTlv('0005AB')).toBeNull();
    expect(parseTlv('0X02AB')).toBeNull();
  });

  it('round-trips a static BR Code with a valid CRC', () => {
    const code = buildBrCode({ key: 'pix@aurora-investimentos.example', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO', amount: '10.00' });
    const p = parseBrCode(code);
    expect(p).toMatchObject({
      key: 'pix@aurora-investimentos.example',
      merchantName: 'AURORA INVESTIMENTOS SA',
      merchantCity: 'SAO PAULO',
      amount: '10.00',
      crcValid: true,
    });
    expect(code.slice(-8, -4)).toBe('6304');
  });

  it('flags a tampered payload or CRC', () => {
    const code = buildBrCode({ key: '+5511912345678', merchantName: 'JOAO P SILVA', merchantCity: 'SAO PAULO' });
    expect(parseBrCode(`${code.slice(0, -4)}0000`)?.crcValid).toBe(false);
    const swapped = code.replace('JOAO P SILVA', 'JOAO P SOUZA');
    expect(parseBrCode(swapped)?.crcValid).toBe(false);
  });

  it('is not a Pix BR Code without the br.gov.bcb.pix GUI', () => {
    const body = '000201' + '26180014br.gov.bcb.xyz' + '5303986' + '5802BR' + '6304';
    expect(parseBrCode(body + crc16(body))).toBeNull();
  });

  it('reads the location URL of a dynamic Pix (subfield 25)', () => {
    const code = buildBrCode({ locationUrl: 'pix.aurora-investimentos.example/qr/v2/9f2c', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
    expect(parseBrCode(code)).toMatchObject({ key: null, locationUrl: 'pix.aurora-investimentos.example/qr/v2/9f2c', crcValid: true });
  });

  it('rejects a code whose CRC field ends past 512 chars', () => {
    const long = buildBrCode({ key: '+5511912345678', merchantName: 'X', merchantCity: 'Y', txid: 'A'.repeat(25) });
    expect(parseBrCode(long)).not.toBeNull();
    const body = '000201' + Array.from({ length: 6 }, () => '2799' + 'B'.repeat(99)).join('') + '26360014br.gov.bcb.pix0114+55119123456786304';
    expect(body.length + 4).toBeGreaterThan(512);
    expect(parseBrCode(body + crc16(body))).toBeNull();
  });

  it('sanitizes the attacker-controlled merchant name', () => {
    expect(sanitizeMerchantName('<b>JOAO</b> "SILVA" ; https://x.y/z')).toBe('bJOAOb SILVA httpsx.yz');
    expect(sanitizeMerchantName('A'.repeat(50))).toHaveLength(30);
  });

  it('scans a BR Code embedded in text and stops at the CRC', () => {
    const code = buildBrCode({ key: '123e4567-e89b-42d3-a456-426614174000', merchantName: 'LOJA X', merchantCity: 'RIO' });
    const text = `pague: ${code} obrigado`;
    expect(scanBrCode(text, text.indexOf('000201'))?.raw).toBe(code);
  });
});

describe('domain analyzer', () => {
  it('decodes punycode and builds visual skeletons', () => {
    expect(decodePunycode('urora-investimentos-pop')).toBe('аurora-investimentos');
    expect(skeleton('аurora-investimentos')).toBe(skeleton('aurora-investimentos'));
    expect(skeleton('aurora-investirnentos')).toBe(skeleton('aurora-investimentos'));
    expect(skeleton('aur0ra-investimentos')).toBe(skeleton('aurora-investimentos'));
    expect(editDistance('aurora-ri', 'aurora-rj')).toBe(1);
  });

  it('decodes punycode with the delimiter at index 0', () => {
    expect(decodePunycode('tda')).toBe('ü');
    expect(decodePunycode('-tda')).toBe('ü');
  });

  it('IP-address hosts get a decisive atenção signal', () => {
    const s = domainSignals('192.168.0.10', null, brand, NOW);
    expect(s).toEqual([expect.objectContaining({ id: 'dominio_ip', peso: 15, decisivo: 'atencao' })]);
  });

  it('a domain that only contains the brand word is not a lookalike', () => {
    for (const h of ['padaria-aurora.example', 'auroraboreal-turismo.example', 'aurora.example']) {
      expect(findLookalike(h, brand), h).toBeNull();
    }
    for (const h of ['aurora-resgate.example', 'aurora-suporte.xyz', 'aurorapix.example', 'minhaconta-aurora.example']) {
      expect(findLookalike(h, brand)?.kind, h).toBe('imita');
    }
  });

  it('finds homoglyphs, typosquats and brand-token lookalikes, never the official domain', () => {
    expect(findLookalike('xn--urora-investimentos-pop.example', brand)).toEqual({ kind: 'homoglifo', official: 'aurora-investimentos.example' });
    expect(findLookalike('aurora-investirnentos.example', brand)).toEqual({ kind: 'homoglifo', official: 'aurora-investimentos.example' });
    expect(findLookalike('aurora-investimento.example', brand)?.kind).toBe('imita');
    expect(findLookalike('aurora-investimentos-resgate.example', brand)).toEqual({ kind: 'imita', official: 'aurora-investimentos.example' });
    expect(findLookalike('aurora-suporte.xyz', brand)?.kind).toBe('imita');
    expect(findLookalike('aurora-investimentos.example', brand)).toBeNull();
    expect(findLookalike('padaria-do-ze.example', brand)).toBeNull();
    expect(findLookalike('aurora-investimentos-resgate.example', NO_BRAND)).toBeNull();
  });

  it('young lookalike domain emits age, cert, DMARC and lookalike signals', () => {
    const info: DomainInfo = { registeredAt: daysAgo(4), certIssuedAt: daysAgo(2), dmarc: false };
    const s = domainSignals('aurora-investimentos-resgate.example', info, brand, NOW);
    expect(ids(s)).toEqual(['dominio_imita_oficial', 'dominio_novo', 'dominio_certificado_novo', 'dominio_sem_dmarc']);
    expect(s.map((x) => x.motivo)).toContain('domínio criado há 4 dias');
    expect(s.map((x) => x.motivo)).toContain('imita aurora-investimentos.example');
  });

  it('old unrelated domain with DMARC emits nothing', () => {
    const info: DomainInfo = { registeredAt: daysAgo(2190), certIssuedAt: daysAgo(60), dmarc: true };
    expect(domainSignals('padaria-do-ze.example', info, brand, NOW)).toEqual([]);
  });

  it('unknown facts give an informational signal with zero weight', () => {
    const s = domainSignals('desconhecido-total.example', null, brand, NOW);
    expect(s).toEqual([expect.objectContaining({ id: 'dominio_sem_consulta', peso: 0, motivo: 'não foi possível consultar a idade do domínio' })]);
  });

  it('flags unusual TLDs', () => {
    expect(ids(domainSignals('promo-qualquer.xyz', null, brand, NOW))).toContain('dominio_tld_incomum');
  });
});

describe('CNPJ analyzer', () => {
  const base: CnpjInfo = {
    cnpj: '11222333000181',
    razaoSocial: 'MODA RAPIDA COMERCIO DE ROUPAS LTDA',
    nomeFantasia: null,
    situacao: 'ATIVA',
    abertura: daysAgo(21),
    cnae: { codigo: '4781-4/00', descricao: 'Comércio varejista de artigos do vestuário e acessórios' },
  };

  it('invalid check digits', () => {
    expect(ids(cnpjSignals(false, null, brand, NOW, true))).toEqual(['cnpj_invalido']);
  });

  it('young, non-financial, divergent name: one signal per reason', () => {
    const s = cnpjSignals(true, base, brand, NOW, true);
    expect(ids(s)).toEqual(['cnpj_recente', 'cnpj_cnae_nao_financeiro', 'cnpj_nome_divergente']);
    expect(s[0]?.motivo).toBe('empresa aberta há 21 dias');
  });

  it('baixado and other irregular situations', () => {
    expect(cnpjSignals(true, { ...base, situacao: 'BAIXADA' }, brand, NOW, true)[0]).toMatchObject({ id: 'cnpj_baixado', motivo: 'CNPJ baixado na Receita' });
    expect(ids(cnpjSignals(true, { ...base, situacao: 'INAPTA' }, brand, NOW, true))).toContain('cnpj_situacao_irregular');
  });

  it('financial, old company with the brand name emits nothing', () => {
    const ok: CnpjInfo = { ...base, razaoSocial: 'AURORA INVESTIMENTOS S.A.', abertura: daysAgo(3650), cnae: { codigo: '6630-4/00', descricao: 'Fundos' } };
    expect(cnpjSignals(true, ok, brand, NOW, true)).toEqual([]);
  });

  it('name and CNAE are compared only when the message claims the brand', () => {
    expect(ids(cnpjSignals(true, base, brand, NOW, false))).toEqual(['cnpj_recente']);
    expect(mentionsBrand('Somos a Aurora Investimentos S.A.', brand)).toBe(true);
    expect(mentionsBrand('Acesse aurora-suporte.xyz', brand)).toBe(true);
    expect(mentionsBrand('Nota fiscal da Padaria do Zé', brand)).toBe(false);
  });

  it('unknown CNPJ is informational only', () => {
    expect(cnpjSignals(true, null, brand, NOW, true)).toEqual([expect.objectContaining({ id: 'cnpj_sem_consulta', peso: 0 })]);
  });
});

describe('Pix analyzer and detectors', () => {
  it('validates CPF check digits', () => {
    expect(isValidCpf('123.456.789-09')).toBe(true);
    expect(isValidCpf('123.456.789-00')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });

  it('detects formatted and bare CPFs as Pix keys, but not mobile numbers', () => {
    expect(extractEntities('Pix: 123.456.789-09')).toMatchObject([{ tipo: 'pix', pixKind: 'cpf', value: '12345678909', display: '123.456.789-09' }]);
    expect(extractEntities('chave 12345678909')).toMatchObject([{ tipo: 'pix', pixKind: 'cpf' }]);
    expect(extractEntities('Pix 123.456.789-00')).toEqual([]);
    expect(extractEntities('11987654321')).toMatchObject([{ tipo: 'pix', pixKind: 'phone', value: '+5511987654321' }]);
  });

  it('ignores CPFs without Pix context nearby', () => {
    expect(extractEntities('Recibo: CPF do titular 123.456.789-09, valor R$ 40,00')).toEqual([]);
    expect(extractEntities('123.456.789-09')).toEqual([]);
  });

  it('dedupes BR Codes on the payload, not on the key', () => {
    const a = buildBrCode({ key: 'pix@aurora-investimentos.example', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
    const r = extractEntities(`pix@aurora-investimentos.example ou ${a}`);
    expect(r).toHaveLength(2);
    expect(r[1]?.brcode).toBeDefined();
    expect(extractEntities(`${a} ${a}`)).toHaveLength(1);
    const noKey1 = buildBrCode({ merchantName: 'LOJA A', merchantCity: 'RIO' });
    const noKey2 = buildBrCode({ merchantName: 'LOJA B', merchantCity: 'RIO' });
    expect(extractEntities(`${noKey1} e ${noKey2}`)).toHaveLength(2);
  });

  it('dynamic BR Code adds its location host as a link entity', () => {
    const code = buildBrCode({ locationUrl: 'pix.aurora-investimentos.example/qr/v2/9f2c', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
    expect(extractEntities(code).map((e) => [e.tipo, e.value])).toEqual([
      ['pix', 'brcode:aurora-investimentos.example'],
      ['link', 'aurora-investimentos.example'],
    ]);
    const [pix] = extractEntities(code);
    expect(ids(pixSignals(pix!, brand))).not.toContain('brcode_sem_chave');
  });

  it('BR Code key of unknown kind counts as outside the registry', () => {
    const [e] = extractEntities(buildBrCode({ key: 'chave-estranha', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' }));
    expect(e?.pixKind).toBeUndefined();
    expect(ids(pixSignals(e!, brand))).toEqual(['pix_fora_do_registro']);
  });

  it('BR Code wins over the inner key, URL fragments and numbers', () => {
    const code = buildBrCode({ key: 'pix@aurora-resgate.example', merchantName: 'JOAO P SILVA', merchantCity: 'SAO PAULO', amount: '297.00' });
    const r = extractEntities(`Copie o código: ${code}`);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ tipo: 'pix', pixKind: 'email', value: 'pix@aurora-resgate.example' });
    expect(r[0]?.brcode?.merchantName).toBe('JOAO P SILVA');
  });

  it('CPF key: pessoa física signal', () => {
    const [e] = extractEntities('Pix 123.456.789-09');
    expect(pixSignals(e!, brand)).toEqual([expect.objectContaining({ id: 'pix_chave_pessoa_fisica', motivo: 'chave de pessoa física para pagamento em nome de empresa' })]);
  });

  it('email key on a lookalike domain', () => {
    const [e] = extractEntities('suporte@aurora-resgate.example');
    expect(ids(pixSignals(e!, brand))).toEqual(['pix_email_imita_oficial', 'pix_fora_do_registro']);
  });

  it('BR Code: divergent merchant and invalid CRC', () => {
    const code = buildBrCode({ key: '+5511912345678', merchantName: 'JOAO P SILVA', merchantCity: 'SAO PAULO' });
    const [good] = extractEntities(code);
    const s = pixSignals(good!, brand);
    expect(s.find((x) => x.id === 'brcode_favorecido_divergente')?.motivo).toBe('favorecido diferente da empresa oficial ("JOAO P SILVA")');
    expect(ids(s)).not.toContain('brcode_crc_invalido');
    const [bad] = extractEntities(`${code.slice(0, -4)}0000`);
    expect(pixSignals(bad!, brand).find((x) => x.id === 'brcode_crc_invalido')?.motivo).toBe('código Pix adulterado (CRC inválido)');
  });

  it('BR Code with the official merchant name has no merchant signal', () => {
    const code = buildBrCode({ key: '688c4b81-1d8b-45c2-96cb-97ab33a94490', merchantName: 'AURORA INVESTIMENTOS SA', merchantCity: 'SAO PAULO' });
    const [e] = extractEntities(code);
    expect(pixSignals(e!, brand)).toEqual([]);
  });
});

describe('text analyzer', () => {
  it('fee and urgency', () => {
    expect(ids(textSignals('Para liberar, pague a taxa de liberação hoje.'))).toEqual(['texto_taxa_liberacao', 'texto_urgencia']);
  });

  it('seed phrase and wallet password requests are decisive (Regra 1)', () => {
    for (const t of [
      'Informe suas 12 palavras de recuperação para validar',
      'Envie sua seed phrase ao suporte',
      'digite a frase de recuperação da carteira',
      'Não perca o prazo: informe suas 12 palavras',
    ]) {
      expect(textSignals(t).find((s) => s.id === 'texto_pede_seed')?.decisivo, t).toBe('perigo');
    }
    expect(ids(textSignals('confirme a senha da sua carteira'))).toContain('texto_pede_senha_carteira');
  });

  it('asking for a password or an SMS/verification code is decisive (account takeover)', () => {
    for (const t of [
      'Acesse https://www.aurora-investimentos.example e me passe o código que chegou por SMS para eu concluir seu resgate.',
      'Informe o código de verificação que enviamos para o seu celular',
      'Para liberar, digite sua senha do banco aqui',
      'Confirme sua senha respondendo esta mensagem',
      'me envie o código que chegou no WhatsApp',
    ]) {
      expect(textSignals(t).find((s) => s.id === 'texto_pede_codigo')?.decisivo, t).toBe('perigo');
    }
  });

  it('the assessor session code and safety advice are not code requests', () => {
    for (const t of [
      'Seu assessor vai confirmar o código IS-482913 durante a ligação.',
      'Meu assessor confirmou o código IS-482913 após acessar https://aurora-ri.example.',
      'Nunca informe o código que chegou por SMS a ninguém.',
      'A Aurora não pede sua senha.',
      'O código de verificação chegou por SMS.',
    ]) {
      expect(ids(textSignals(t)), t).not.toContain('texto_pede_codigo');
    }
  });

  it('asking for an ID photo or a selfie is at least atenção', () => {
    const s = textSignals('Atualize seu cadastro enviando foto do RG e uma selfie para este número.');
    expect(s.find((x) => x.id === 'texto_pede_documento')?.decisivo).toBe('atencao');
    expect(ids(textSignals('Nunca envie selfie ou foto do documento por mensagem.'))).not.toContain('texto_pede_documento');
  });

  it('ignores warnings that negate the request', () => {
    for (const t of [
      'A Aurora nunca pede suas 12 palavras de recuperação.',
      'Não compartilhe sua seed phrase com ninguém.',
      'Ninguém da Aurora vai pedir a senha da sua carteira.',
      'Nós não cobramos taxa de liberação.',
    ]) {
      expect(textSignals(t), t).toEqual([]);
    }
  });

  it('safety advice that mentions the seed phrase is not a request', () => {
    for (const t of [
      'Guarde suas 12 palavras em papel, longe do celular.',
      'Nunca compartilhe sua frase de recuperação.',
      'Sua seed phrase é só sua.',
      'Dica: anote a frase de recuperação e guarde em local seguro.',
    ]) {
      expect(ids(textSignals(t)), t).not.toContain('texto_pede_seed');
    }
  });

  it('fee rule matches the reversed order and ignores "no fee" statements', () => {
    expect(ids(textSignals('Para desbloquear o saque, pague a taxa de R$ 50.'))).toContain('texto_taxa_liberacao');
    for (const t of ['Não há taxa de liberação.', 'Resgate sem taxa de saque.', 'Você está isento de taxa de resgate.', 'Zero de taxa de transferência!', 'Não existe taxa de liberação']) {
      expect(ids(textSignals(t)), t).not.toContain('texto_taxa_liberacao');
    }
  });

  it('does not split sentences on dots inside numbers, domains or "S.A."', () => {
    expect(ids(textSignals('Aurora Investimentos S.A. informa: para liberar R$ 8.000 pague a taxa no site x.example hoje'))).toContain('texto_taxa_liberacao');
    expect(ids(textSignals('Nunca informe, pela Aurora S.A., ... ok'))).toEqual([]);
  });

  it('a negated mention does not hide a real request later in the sentence', () => {
    expect(ids(textSignals('nunca compartilhe sua seed, mas informe aqui suas 12 palavras'))).toContain('texto_pede_seed');
  });

  it('plain chat has no signals', () => {
    expect(textSignals('olá, tudo bem? até amanhã')).toEqual([]);
  });
});
