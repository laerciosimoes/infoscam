/**
 * Analyst view (InfoScam Shield, /investigacao): crosses the CNPJ a site declares with the real
 * recipient of its Pix. Everything comes from the existing engine (analyzeInput: oracle, analyzers,
 * risk engine, Lina) plus fictional-world lookups for the comparison cards. Pure apart from the
 * provider lookups; the numeric score and the signal weights never appear in the result.
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { z } from 'zod';
import { analyzeInput, lookupWithin, LOOKUP_TIMEOUT_MS, type AnalysisResult, type AnalyzeOptions, type AnalyzedItem } from './analyze';
import { normalizeCompanyName } from './analyzers/brand';
import { sanitizeMerchantName } from './analyzers/brcode';
import { daysSince, plural, type Signal } from './analyzers/signal';
import { formatCnpj, isValidCnpj } from './detect/cnpj';
import { extractEntities, type Entity, type PixKind } from './detect/extract';
import { formatCpf, normalizeLinkHost } from './detect/normalize';
import {
  MAX_CAMPO_CHARS,
  MAX_INVESTIGAR_BODY_BYTES,
  MSG_CAMPO_LONGO,
  MSG_CAMPO_VAZIO,
  MSG_CORPO_GRANDE,
  MSG_SO_TELEFONE,
  NOTA_TELEFONE,
  laudoCanonico,
} from './investigate-limits';
import { linaMessage, type Situacao } from './lina/templates';
import type { CnpjInfo, DomainInfo, WorldProvider } from './providers/types';
import { PINNED_KID } from './registry/public-key';
import type { RegistryPayload, SignedRegistry } from './registry/types';
import { verifyRegistry, type VerifyReason } from './registry/verify';
import { COMBOS, maxRisco, MIXED_MESSAGE, UNCONFIRMED, type Grupo, type Risco } from './risk/engine';
import { maskPii } from './sentinel/mask';
import { utf8ByteLength } from './request';

// ---------------------------------------------------------------------------
// Request

export interface InvestigacaoEntrada {
  url?: string;
  cnpj?: string;
  pix?: string;
  telefone?: string;
}

const campo = z
  .string({ error: 'cada campo deve ser um texto' })
  .max(MAX_CAMPO_CHARS, MSG_CAMPO_LONGO)
  .transform((s) => s.trim())
  .optional();

const bodySchema = z.object({ url: campo, cnpj: campo, pix: campo, telefone: campo });

export type ParsedInvestigacao =
  | { ok: true; entrada: InvestigacaoEntrada }
  | { ok: false; erro: string; status: 400 | 413 };

const MSG_BAD_JSON = 'envie um JSON válido no formato {"url": "...", "cnpj": "...", "pix": "...", "telefone": "..."}';

/** Validates the raw body of POST /api/investigar. Errors are user-facing Portuguese messages. */
export function parseInvestigacaoRequest(raw: string): ParsedInvestigacao {
  if (utf8ByteLength(raw) > MAX_INVESTIGAR_BODY_BYTES) return { ok: false, erro: MSG_CORPO_GRANDE, status: 413 };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, erro: MSG_BAD_JSON, status: 400 };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, erro: MSG_BAD_JSON, status: 400 };
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? 'requisição inválida', status: 400 };
  const entrada: InvestigacaoEntrada = {};
  for (const k of ['url', 'cnpj', 'pix', 'telefone'] as const) {
    const v = parsed.data[k];
    if (v) entrada[k] = v;
  }
  if (Object.keys(entrada).length === 0) return { ok: false, erro: MSG_CAMPO_VAZIO, status: 400 };
  // Nothing would be checked: the phone is never analyzed in this demo.
  if (!entrada.url && !entrada.cnpj && !entrada.pix) return { ok: false, erro: MSG_SO_TELEFONE, status: 400 };
  return { ok: true, entrada };
}

// ---------------------------------------------------------------------------
// Result types

export type SeveridadeEvidencia = 'Baixa' | 'Média' | 'Alta' | 'Crítica';
export type EtapaId = 'registro' | 'dominio' | 'receita' | 'pix' | 'titularidade';
export type StatusEtapa = 'ok' | 'alerta' | 'info' | 'sem_dados';
export type EstadoVeredito = 'OFICIAL' | 'NAO_FOI_POSSIVEL_CONFIRMAR' | Risco;
export type EstadoTitularidade = 'divergente' | 'consistente' | 'nao_comparavel';

export interface Achado {
  texto: string;
  fonte: string;
  severidade?: SeveridadeEvidencia;
}

export interface Etapa {
  id: EtapaId;
  titulo: string;
  descricao: string;
  status: StatusEtapa;
  achados: Achado[];
}

export interface CnpjDeclarado {
  /** Formatted CNPJ (company data is public). */
  cnpj: string;
  valido: boolean;
  /** Found in the fictional Receita. */
  encontrado: boolean;
  oficial: boolean;
  razaoSocial: string | null;
  situacao: string | null;
  cnae: string | null;
  /** YYYY-MM-DD. */
  abertura: string | null;
  fonte: string;
}

export interface DestinatarioPix {
  nome: string | null;
  /** Masked like the Sentinel log (CPF/CNPJ/e-mail). */
  documento: string | null;
  pessoa: 'PF' | 'PJ' | 'indeterminado';
  tipoChave: string;
  /** E-mail keys: the key's domain. */
  dominio: string | null;
  oficial: boolean;
  fonte: string;
}

export interface Titularidade {
  estado: EstadoTitularidade;
  titulo: string;
  motivo: string;
}

export interface Evidencia {
  categoria: string;
  fonte: string;
  severidade: SeveridadeEvidencia;
  justificativa: string;
}

export interface Investigacao {
  veredito: { estado: EstadoVeredito; risco: Risco; rotulo: string };
  lina: string;
  etapas: Etapa[];
  titularidade: Titularidade;
  declarado: CnpjDeclarado | null;
  destinatario: DestinatarioPix | null;
  evidencias: Evidencia[];
  telefone: { informado: boolean; nota: string };
  registro: AnalysisResult['registro'];
  mensagem?: string;
  /** Some finding comes from the fictional demo world (see AnalysisResult.ficticio). */
  ficticio?: true;
  auditoria: {
    /** SHA-256 (hex) of canonicalize(this result without auditoria.sha256). */
    sha256: string;
    algoritmo: 'SHA-256 do JSON canônico (sem o campo auditoria.sha256)';
    emitidoEm: string;
    jobId: string;
    registro: { versao: number | null; kid: string | null; assinaturaValida: boolean; dentroDaValidade: boolean };
  };
}

// ---------------------------------------------------------------------------
// Labels and sources

export const TITULO_DIVERGENTE = 'DIVERGÊNCIA DE TITULARIDADE DETECTADA';
export const TITULO_CONSISTENTE = 'TITULARIDADE CONSISTENTE';
export const TITULO_NAO_COMPARAVEL = 'não foi possível comparar';

export const FONTE_REGISTRO = 'registro oficial assinado (Ed25519)';
/** Fallback label for lookup facts; live answers carry their own source (DomainInfo/CnpjInfo.fonte). */
export const FONTE_MUNDO = 'mundo fictício da demo';
export const FONTE_RDAP_SEM_RESPOSTA = 'RDAP (sem resposta)';
export const FONTE_RECEITA_SEM_RESPOSTA = 'Receita Federal (sem resposta)';
export const FONTE_ANALISE = 'análise do InfoScam';
export const FONTE_BRCODE = 'BR Code (lido do próprio código)';
export const FONTE_MOTOR = 'motor de risco do InfoScam';

export const ROTULO_VEREDITO: Record<EstadoVeredito, string> = {
  OFICIAL: 'OFICIAL',
  NAO_FOI_POSSIVEL_CONFIRMAR: 'NÃO FOI POSSÍVEL CONFIRMAR',
  baixo: 'RISCO BAIXO',
  atencao: 'ATENÇÃO',
  perigo: 'PERIGO',
};

const CATEGORIA: Record<Grupo, string> = {
  dominio: 'Domínio',
  cnpj: 'Receita Federal & CNPJ',
  pix: 'Pix / BR Code',
  conteudo: 'Conteúdo',
  carteira: 'Carteira',
};

/** Signals whose facts come from the fictional-world lookups (Receita, RDAP, TLS, DNS). */
const FATOS_DO_MUNDO = new Set<string>([
  'dominio_novo',
  'dominio_certificado_novo',
  'dominio_sem_dmarc',
  'dominio_sem_consulta',
  'cnpj_baixado',
  'cnpj_situacao_irregular',
  'cnpj_recente',
  'cnpj_cnae_nao_financeiro',
  'cnpj_nome_divergente',
  'cnpj_sem_consulta',
]);

/** consulta: the source that answered for this item (live RDAP/Receita or the demo world), if any. */
function fonteDoSinal(s: Signal, consulta?: string): string {
  if (s.id === 'dominio_sem_consulta') return FONTE_RDAP_SEM_RESPOSTA;
  if (s.id === 'cnpj_sem_consulta') return FONTE_RECEITA_SEM_RESPOSTA;
  if (FATOS_DO_MUNDO.has(s.id)) return consulta ?? FONTE_MUNDO;
  if (s.id.startsWith('brcode_')) return FONTE_BRCODE;
  return FONTE_ANALISE;
}

/**
 * Severity of one signal, from the band it forces on its own: a decisive perigo → Crítica, a
 * decisive atenção → Alta, any other weighted signal → Média, an informational one → Baixa.
 */
export function severidadeDoSinal(s: Pick<Signal, 'peso' | 'decisivo'>): SeveridadeEvidencia {
  if (s.decisivo === 'perigo') return 'Crítica';
  if (s.decisivo === 'atencao') return 'Alta';
  return s.peso > 0 ? 'Média' : 'Baixa';
}

function severidadeDoPiso(floor: Exclude<Risco, 'baixo'>): SeveridadeEvidencia {
  return floor === 'perigo' ? 'Crítica' : 'Alta';
}

const RANK_SEV: Record<SeveridadeEvidencia, number> = { Baixa: 0, Média: 1, Alta: 2, Crítica: 3 };

// ---------------------------------------------------------------------------
// Helpers

/** Composition of the analyzed text. The blank line keeps the "Chave Pix" context away from the CNPJ line. */
const SEPARADOR = `\n${' '.repeat(48)}\n`;
const PREFIXO = { url: 'Site: ', cnpj: 'CNPJ: ', pix: 'Chave Pix: ' } as const;
type CampoAnalisado = keyof typeof PREFIXO;

export function composeInvestigationText(e: InvestigacaoEntrada): string {
  return (['url', 'cnpj', 'pix'] as const)
    .filter((k) => e[k])
    .map((k) => `${PREFIXO[k]}${e[k]}`)
    .join(SEPARADOR);
}

const keyOf = (tipo: string, valor: string) => `${tipo}:${valor}`;

function sameName(a: string, b: string): boolean {
  const x = normalizeCompanyName(a);
  const y = normalizeCompanyName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // Pix merchant names are truncated at 25 chars.
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 10 && long.startsWith(short);
}

const isoDay = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

const TIPO_CHAVE: Record<PixKind, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'e-mail',
  phone: 'telefone',
  evp: 'chave aleatória',
};

function tipoChave(e: Entity): string {
  if (e.tipo === 'cnpj') return 'CNPJ';
  if (e.pixKind) return TIPO_CHAVE[e.pixKind];
  if (e.brcode?.locationUrl) return 'Pix dinâmico (sem chave)';
  return 'não identificada';
}

function companyLabel(reg: RegistryPayload): string {
  return reg.company.name.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

/** Default job id: "PF-INV-" + 8 random base36 chars. */
export function newJobId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  // 252 = 7 × 36: reject the top bytes so every char is uniform.
  let out = '';
  while (out.length < 8) {
    for (const b of random(16)) {
      if (b < 252 && out.length < 8) out += alphabet[b % 36];
    }
  }
  return `IS-INV-${out}`;
}

/** SHA-256 (hex) of the canonical JSON of the result without auditoria.sha256. */
export function auditHash<T extends { auditoria: object }>(result: T): string {
  return bytesToHex(sha256(new TextEncoder().encode(laudoCanonico(result))));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Masks a Pix key for display: CPF/CNPJ/e-mail like the Sentinel log; phone and random keys keep a few chars. */
export function maskChavePix(valor: string): string {
  const v = maskPii(valor);
  if (/^\+\d{8,}$/.test(v)) return `${v.slice(0, 5)}${'*'.repeat(v.length - 7)}${v.slice(-2)}`;
  if (UUID.test(v)) return `${v.slice(0, 4)}…${v.slice(-4)}`;
  return v;
}

const REGISTRO_MOTIVO: Record<Exclude<VerifyReason, 'ok'>, string> = {
  malformed: 'registro oficial ilegível',
  unknown_key: 'registro assinado por chave desconhecida',
  revoked_key: 'registro assinado por uma chave revogada',
  bad_signature: 'assinatura do registro oficial inválida',
  not_yet_valid: 'registro oficial ainda não está em vigor',
  expired: 'registro oficial fora da validade',
  rollback: 'versão antiga do registro rejeitada (proteção anti-rollback)',
};

// ---------------------------------------------------------------------------
// Titularidade

interface Recebedor {
  view: DestinatarioPix;
  /** Normalized CNPJ when the recipient is a known company. */
  cnpj: string | null;
}

async function resolveRecipient(
  e: Entity,
  item: AnalyzedItem | undefined,
  reg: RegistryPayload | null,
  provider: WorldProvider,
  ms: number,
  declaredCnpj: string | null,
): Promise<Recebedor> {
  const merchant = e.brcode?.merchantName ? sanitizeMerchantName(e.brcode.merchantName) || null : null;
  const oficial = !!reg && item?.veredito === 'OFICIAL';
  const base = { tipoChave: tipoChave(e), dominio: null as string | null, oficial };

  if (e.pixKind === 'cpf') {
    return {
      cnpj: null,
      view: { ...base, nome: merchant, documento: maskPii(formatCpf(e.value)), pessoa: 'PF', fonte: e.brcode ? FONTE_BRCODE : FONTE_ANALISE },
    };
  }
  if (e.pixKind === 'cnpj' || e.tipo === 'cnpj') {
    const info = await lookupWithin((s) => provider.cnpjInfo(e.value, s), ms);
    return {
      cnpj: e.value,
      view: {
        ...base,
        nome: info?.razaoSocial ?? merchant,
        documento: maskPii(formatCnpj(e.value)),
        pessoa: 'PJ',
        fonte: info ? (info.fonte ?? FONTE_MUNDO) : e.brcode ? FONTE_BRCODE : FONTE_ANALISE,
      },
    };
  }
  const dominio = e.pixKind === 'email' ? normalizeLinkHost(e.value.split('@')[1] ?? '') : null;
  if (oficial && reg) {
    // A key in the signed registry belongs to the registry's company (the declared CNPJ when it is one of its CNPJs).
    const cnpj = declaredCnpj && reg.cnpjs.includes(declaredCnpj) ? declaredCnpj : (reg.cnpjs[0] ?? null);
    const info = cnpj ? await lookupWithin((s) => provider.cnpjInfo(cnpj, s), ms) : null;
    return {
      cnpj,
      view: {
        ...base,
        dominio,
        nome: info?.razaoSocial ?? companyLabel(reg),
        documento: cnpj ? maskPii(formatCnpj(cnpj)) : null,
        pessoa: 'PJ',
        fonte: FONTE_REGISTRO,
      },
    };
  }
  return {
    cnpj: null,
    view: { ...base, dominio, nome: merchant, documento: null, pessoa: 'indeterminado', fonte: e.brcode ? FONTE_BRCODE : FONTE_ANALISE },
  };
}

/**
 * Divergent when the recipient is a pessoa física, or a company whose CNPJ (or, without one, whose
 * name) differs from the declared one. Consistent only when they match. Case- and accent-insensitive.
 */
export function compareOwnership(
  declarado: { cnpj: string; razaoSocial: string | null; nomeFantasia?: string | null; valido?: boolean } | null,
  recebedor: { pessoa: DestinatarioPix['pessoa']; cnpj: string | null; nome: string | null } | null,
): Titularidade {
  if (!declarado && !recebedor) {
    return { estado: 'nao_comparavel', titulo: TITULO_NAO_COMPARAVEL, motivo: 'informe o CNPJ anunciado e a chave ou o Pix copia-e-cola' };
  }
  if (!declarado) {
    return { estado: 'nao_comparavel', titulo: TITULO_NAO_COMPARAVEL, motivo: 'falta o CNPJ anunciado no site para comparar com o recebedor do Pix' };
  }
  if (!recebedor) {
    return { estado: 'nao_comparavel', titulo: TITULO_NAO_COMPARAVEL, motivo: 'falta a chave ou o Pix copia-e-cola para saber quem recebe o dinheiro' };
  }
  if (declarado.valido === false) {
    return { estado: 'nao_comparavel', titulo: TITULO_NAO_COMPARAVEL, motivo: 'o CNPJ anunciado é inválido (dígitos verificadores), então não há empresa declarada para comparar' };
  }
  const alvo = declarado.razaoSocial ? `${declarado.razaoSocial} (CNPJ ${formatCnpj(declarado.cnpj)})` : `o CNPJ declarado (${formatCnpj(declarado.cnpj)})`;
  const quem = recebedor.nome ? ` (${recebedor.nome})` : '';
  if (recebedor.pessoa === 'PF') {
    return { estado: 'divergente', titulo: TITULO_DIVERGENTE, motivo: `o Pix vai para uma pessoa física${quem}, não para ${alvo}` };
  }
  if (recebedor.cnpj) {
    if (recebedor.cnpj === declarado.cnpj) {
      return { estado: 'consistente', titulo: TITULO_CONSISTENTE, motivo: `o recebedor do Pix é a mesma empresa do CNPJ declarado: ${alvo}` };
    }
    const nome = recebedor.nome ?? 'outra empresa';
    return {
      estado: 'divergente',
      titulo: TITULO_DIVERGENTE,
      motivo: `o Pix vai para ${nome} (CNPJ ${maskPii(formatCnpj(recebedor.cnpj))}), não para ${alvo}`,
    };
  }
  if (recebedor.nome && declarado.razaoSocial) {
    const iguais = sameName(recebedor.nome, declarado.razaoSocial) || (!!declarado.nomeFantasia && sameName(recebedor.nome, declarado.nomeFantasia));
    return iguais
      ? { estado: 'consistente', titulo: TITULO_CONSISTENTE, motivo: `o favorecido do Pix (${recebedor.nome}) tem o mesmo nome de ${alvo}` }
      : { estado: 'divergente', titulo: TITULO_DIVERGENTE, motivo: `o favorecido do Pix é ${recebedor.nome}, não ${alvo}` };
  }
  return {
    estado: 'nao_comparavel',
    titulo: TITULO_NAO_COMPARAVEL,
    motivo: recebedor.nome
      ? 'o CNPJ declarado não foi encontrado na Receita, então o nome do favorecido não tem com o que ser comparado'
      : 'a chave Pix não identifica o titular (sem CPF, CNPJ ou nome do favorecido)',
  };
}

// ---------------------------------------------------------------------------
// investigate()

export interface InvestigateOptions extends AnalyzeOptions {
  /** Job id generator (tests). */
  jobId?: () => string;
}

const TITULOS: Record<EtapaId, { titulo: string; descricao: string }> = {
  registro: { titulo: 'Registro oficial', descricao: 'assinatura e versão do registro da empresa' },
  dominio: { titulo: 'Domínio', descricao: 'idade, certificado TLS, DMARC e imitação' },
  receita: { titulo: 'Receita Federal & CNPJ', descricao: 'situação, data de abertura e CNAE' },
  pix: { titulo: 'Pix / BR Code', descricao: 'CRC, favorecido e tipo de chave' },
  titularidade: { titulo: 'Cruzamento de titularidade', descricao: 'CNPJ declarado x destinatário real do Pix' },
};

/** Domain facts not already stated by a signal (a young domain already reads "domínio criado há N dias"). */
function domainFacts(info: DomainInfo | null, now: Date, sinais: readonly Signal[]): Achado[] {
  if (!info) return sinais.some((s) => s.id === 'dominio_sem_consulta') ? [] : [{ texto: 'nenhuma fonte trouxe dados de registro deste domínio', fonte: FONTE_RDAP_SEM_RESPOSTA }];
  const fonte = info.fonte ?? FONTE_MUNDO;
  const has = (id: string) => sinais.some((s) => s.id === id);
  const out: Achado[] = [];
  const age = daysSince(info.registeredAt, now);
  if (age !== null && !has('dominio_novo')) out.push({ texto: `domínio registrado há ${plural(age, 'dia', 'dias')}`, fonte });
  const cert = daysSince(info.certIssuedAt, now);
  if (cert !== null && !has('dominio_certificado_novo')) out.push({ texto: `certificado TLS emitido há ${plural(cert, 'dia', 'dias')}`, fonte });
  if (info.dmarc === true) out.push({ texto: 'política DMARC publicada', fonte });
  return out;
}

function cnpjFacts(info: CnpjInfo | null, now: Date): Achado[] {
  if (!info) return [];
  const age = daysSince(info.abertura, now);
  const fonte = info.fonte ?? FONTE_MUNDO;
  return [
    { texto: `razão social: ${info.razaoSocial}`, fonte },
    { texto: `situação cadastral: ${info.situacao}`, fonte },
    ...(age !== null ? [{ texto: `aberta em ${isoDay(info.abertura)} (há ${plural(age, 'dia', 'dias')})`, fonte }] : []),
    { texto: `CNAE ${info.cnae.codigo}: ${info.cnae.descricao}`, fonte },
  ];
}

/**
 * Runs the analyst investigation over the 4 fields. The band comes from analyzeInput over the
 * composed text (url, CNPJ, Pix; the phone is never analyzed). Fail-closed: OFICIAL only when the
 * registry is trusted, every item is OFICIAL, the band is baixo and the ownership does not diverge.
 */
export async function investigate(
  entrada: InvestigacaoEntrada,
  signedRegistry: SignedRegistry,
  now: Date,
  provider: WorldProvider,
  opts: InvestigateOptions = {},
): Promise<{ resultado: Investigacao; analise: AnalysisResult }> {
  const texto = composeInvestigationText(entrada);
  const analise = await analyzeInput(texto, signedRegistry, now, provider, opts);
  const check = verifyRegistry(signedRegistry, now, { minVersion: opts.minRegistryVersion });
  const trusted = check.ok && !!check.payload;
  const reg = trusted ? (check.payload ?? null) : null;
  const ms = opts.lookupTimeoutMs ?? LOOKUP_TIMEOUT_MS;

  // Which field each analyzed item came from (same prefix as the composed text, so contexts match).
  const porCampo = {} as Record<CampoAnalisado, Entity[]>;
  for (const k of ['url', 'cnpj', 'pix'] as const) porCampo[k] = entrada[k] ? extractEntities(`${PREFIXO[k]}${entrada[k]}`) : [];
  const chaves = (k: CampoAnalisado) => new Set(porCampo[k].map((e) => keyOf(e.tipo, e.display)));
  const idx = analise.itens.map((it, i) => ({ it, i, key: keyOf(it.tipo, it.valor) }));
  const itensDo = (k: CampoAnalisado) => {
    const set = chaves(k);
    return idx.filter((x) => set.has(x.key));
  };

  const sinaisItem = (i: number): Signal[] => analise.sinais.itens[i] ?? [];
  const sinalMotivos = new Set([...analise.sinais.texto, ...analise.sinais.itens.flat()].map((s) => s.motivo));
  const comboMotivos = new Set(COMBOS.map((c) => c.motivo));

  /** Findings of one item: registry verdict, then each signal with its source and severity, then combos. */
  const achadosDo = (x: { it: AnalyzedItem; i: number }): Achado[] => {
    const out: Achado[] = [];
    for (const m of x.it.motivos) {
      if (sinalMotivos.has(m) || comboMotivos.has(m) || m.startsWith('lido de um Pix')) continue;
      // Pix keys are personal data (CPF, e-mail): masked like the Sentinel log, as on the recipient card.
      const valor = x.it.tipo === 'pix' ? maskChavePix(x.it.valor) : x.it.valor;
      out.push({ texto: `${valor}: ${m}`, fonte: FONTE_REGISTRO });
    }
    for (const s of sinaisItem(x.i)) out.push({ texto: s.motivo, fonte: fonteDoSinal(s, x.it.consulta?.fonte), severidade: severidadeDoSinal(s) });
    for (const m of x.it.motivos) {
      const c = COMBOS.find((cc) => cc.motivo === m);
      if (c) out.push({ texto: m, fonte: FONTE_MOTOR, severidade: severidadeDoPiso(c.floor) });
    }
    return out;
  };

  const statusDe = (itens: { it: AnalyzedItem }[], achados: Achado[]): StatusEtapa => {
    if (itens.length === 0 && achados.length === 0) return 'sem_dados';
    if (itens.some((x) => x.it.risco && x.it.risco !== 'baixo') || achados.some((a) => a.severidade && RANK_SEV[a.severidade] >= RANK_SEV.Alta)) {
      return 'alerta';
    }
    if (itens.length > 0 && itens.every((x) => x.it.veredito === 'OFICIAL')) return 'ok';
    return 'info';
  };

  const etapa = (id: EtapaId, status: StatusEtapa, achados: Achado[]): Etapa => ({ id, ...TITULOS[id], status, achados });

  // 1. Registro oficial
  const registroAchados: Achado[] = [];
  if (trusted && check.payload) {
    registroAchados.push({ texto: `assinatura Ed25519 válida (chave ${PINNED_KID})`, fonte: FONTE_REGISTRO });
    registroAchados.push({ texto: `versão ${check.payload.version}, em vigor até ${isoDay(check.payload.valid_until)}`, fonte: FONTE_REGISTRO });
  } else {
    const motivo = check.reason === 'ok' ? REGISTRO_MOTIVO.malformed : REGISTRO_MOTIVO[check.reason];
    registroAchados.push({ texto: motivo, fonte: FONTE_REGISTRO, severidade: 'Alta' });
    registroAchados.push({ texto: 'nenhum item pode ser confirmado como OFICIAL agora', fonte: FONTE_REGISTRO, severidade: 'Alta' });
  }

  // 2. Domínio
  const urlItens = itensDo('url');
  const link = porCampo.url.find((e) => e.tipo === 'link');
  const linkItem = link ? idx.find((x) => x.key === keyOf('link', link.display)) : undefined;
  const dominioAchados: Achado[] = [...urlItens.flatMap(achadosDo)];
  if (link && linkItem && linkItem.it.veredito !== 'OFICIAL') {
    const info = await lookupWithin((s) => provider.domainInfo(link.value, s), ms);
    dominioAchados.unshift(...domainFacts(info, now, sinaisItem(linkItem.i)));
  }
  if (entrada.url && urlItens.length === 0) dominioAchados.push({ texto: 'nenhum endereço de site reconhecido no campo', fonte: FONTE_ANALISE });
  if (porCampo.url.filter((e) => e.tipo === 'link').length > 1) {
    dominioAchados.push({ texto: 'mais de um endereço; só o primeiro foi consultado', fonte: FONTE_ANALISE });
  }

  // 3. Receita & CNPJ
  const cnpjItens = itensDo('cnpj');
  const cnpjEnt = porCampo.cnpj.find((e) => e.tipo === 'cnpj');
  const cnpjInfo = cnpjEnt?.valid ? await lookupWithin((s) => provider.cnpjInfo(cnpjEnt.value, s), ms) : null;
  const receitaAchados: Achado[] = [...cnpjFacts(cnpjInfo, now), ...cnpjItens.flatMap(achadosDo)];
  if (cnpjEnt?.valid && !cnpjInfo) {
    receitaAchados.unshift({ texto: 'CNPJ anunciado não encontrado na Receita Federal nem no mundo fictício da demo', fonte: FONTE_RECEITA_SEM_RESPOSTA, severidade: 'Alta' });
  }
  if (entrada.cnpj && !cnpjEnt) receitaAchados.push({ texto: 'nenhum CNPJ reconhecido no campo', fonte: FONTE_ANALISE });
  if (porCampo.cnpj.filter((e) => e.tipo === 'cnpj').length > 1) {
    receitaAchados.push({ texto: 'mais de um CNPJ; só o primeiro foi cruzado', fonte: FONTE_ANALISE });
  }

  const cnpjOficial = !!cnpjEnt && cnpjItens.some((x) => x.it.tipo === 'cnpj' && x.it.veredito === 'OFICIAL');
  // No CNPJ typed but the site is OFICIAL: the declared company is the registry's company.
  const linkOficial = !!reg && linkItem?.it.veredito === 'OFICIAL';
  const cnpjDoRegistro = !cnpjEnt && linkOficial && reg ? (reg.cnpjs[0] ?? null) : null;
  const infoDoRegistro = cnpjDoRegistro ? await lookupWithin((s) => provider.cnpjInfo(cnpjDoRegistro, s), ms) : null;
  const declarado: CnpjDeclarado | null = cnpjDoRegistro && reg
    ? {
        cnpj: formatCnpj(cnpjDoRegistro),
        valido: true,
        encontrado: !!infoDoRegistro,
        oficial: true,
        razaoSocial: infoDoRegistro?.razaoSocial ?? companyLabel(reg),
        situacao: infoDoRegistro?.situacao ?? null,
        cnae: infoDoRegistro ? `${infoDoRegistro.cnae.codigo} ${infoDoRegistro.cnae.descricao}` : null,
        abertura: isoDay(infoDoRegistro?.abertura),
        fonte: `${FONTE_REGISTRO}: nenhum CNPJ informado, o site é oficial`,
      }
    : cnpjEnt
    ? {
        cnpj: cnpjEnt.display,
        valido: cnpjEnt.valid === true,
        encontrado: !!cnpjInfo,
        oficial: cnpjOficial,
        razaoSocial: cnpjInfo?.razaoSocial ?? null,
        situacao: cnpjEnt.valid ? (cnpjInfo?.situacao ?? null) : 'CNPJ INVÁLIDO',
        cnae: cnpjInfo ? `${cnpjInfo.cnae.codigo} ${cnpjInfo.cnae.descricao}` : null,
        abertura: isoDay(cnpjInfo?.abertura),
        fonte: cnpjInfo ? FONTE_MUNDO : FONTE_ANALISE,
      }
    : null;

  // 4. Pix / BR Code
  const pixItens = itensDo('pix');
  const chavesPix = porCampo.pix.filter((e) => e.tipo === 'pix' || e.tipo === 'cnpj');
  const primeira = porCampo.pix.find((e) => e.tipo === 'pix') ?? porCampo.pix.find((e) => e.tipo === 'cnpj');
  const cnpjKeyInvalida = primeira?.tipo === 'cnpj' && !primeira.valid;
  const brKey = primeira?.brcode?.key?.trim() ?? '';
  const brCnpjInvalido = !!primeira?.brcode && !primeira.pixKind && /^[0-9A-Za-z]{14}$/.test(brKey) && /\d/.test(brKey) && !isValidCnpj(brKey);
  // A CNPJ key with bad check digits identifies nobody: it is reported, not crossed.
  const pixEnt = cnpjKeyInvalida ? undefined : primeira;
  const pixItem = pixEnt ? idx.find((x) => x.key === keyOf(pixEnt.tipo, pixEnt.display)) : undefined;
  const pixAchados: Achado[] = [];
  if (pixEnt?.brcode) {
    const br = pixEnt.brcode;
    pixAchados.push(
      br.crcValid
        ? { texto: `BR Code com CRC válido (${br.crc})`, fonte: FONTE_BRCODE }
        : { texto: `BR Code com CRC inválido (${br.crc}): o código foi alterado`, fonte: FONTE_BRCODE, severidade: 'Alta' },
    );
    if (br.merchantName) pixAchados.push({ texto: `favorecido no código: ${sanitizeMerchantName(br.merchantName)}`, fonte: FONTE_BRCODE });
    if (br.amount) pixAchados.push({ texto: `valor no código: R$ ${br.amount}`, fonte: FONTE_BRCODE });
  }
  if (pixEnt) pixAchados.push({ texto: `tipo de chave: ${tipoChave(pixEnt)}`, fonte: pixEnt.brcode ? FONTE_BRCODE : FONTE_ANALISE });
  if (cnpjKeyInvalida || brCnpjInvalido) {
    pixAchados.push({ texto: 'chave CNPJ com dígitos verificadores inválidos', fonte: brCnpjInvalido ? FONTE_BRCODE : FONTE_ANALISE, severidade: 'Alta' });
  }
  pixAchados.push(...pixItens.flatMap(achadosDo));
  if (entrada.pix && !primeira) pixAchados.push({ texto: 'nenhuma chave Pix ou BR Code reconhecido no campo', fonte: FONTE_ANALISE });
  if (chavesPix.length > 1) pixAchados.push({ texto: 'mais de uma chave; só a primeira foi cruzada', fonte: FONTE_ANALISE });

  const declaredCnpj = cnpjEnt?.valid ? cnpjEnt.value : cnpjDoRegistro;
  const recebedor = pixEnt ? await resolveRecipient(pixEnt, pixItem?.it, reg, provider, ms, declaredCnpj) : null;

  // 5. Titularidade
  const declaradoComparado = cnpjDoRegistro
    ? { cnpj: cnpjDoRegistro, razaoSocial: declarado?.razaoSocial ?? null, nomeFantasia: infoDoRegistro?.nomeFantasia ?? null, valido: true }
    : cnpjEnt
      ? { cnpj: cnpjEnt.value, razaoSocial: cnpjInfo?.razaoSocial ?? null, nomeFantasia: cnpjInfo?.nomeFantasia ?? null, valido: cnpjEnt.valid === true }
      : null;
  const titularidade = compareOwnership(
    declaradoComparado,
    recebedor ? { pessoa: recebedor.view.pessoa, cnpj: recebedor.cnpj, nome: recebedor.view.nome } : null,
  );
  // Analyst view only (analyzeInput and /verificar are untouched): the money going to a pessoa física
  // is at least perigo, to another company at least atenção.
  const pisoTitularidade: Exclude<Risco, 'baixo'> | null =
    titularidade.estado !== 'divergente' ? null : recebedor?.view.pessoa === 'PF' ? 'perigo' : 'atencao';
  const sevTitularidade: SeveridadeEvidencia | undefined = pisoTitularidade
    ? severidadeDoPiso(pisoTitularidade)
    : titularidade.estado === 'consistente'
      ? 'Baixa'
      : undefined;
  const titAchados: Achado[] = [{ texto: titularidade.motivo, fonte: FONTE_ANALISE, ...(sevTitularidade ? { severidade: sevTitularidade } : {}) }];

  const etapas: Etapa[] = [
    etapa('registro', trusted ? 'ok' : 'alerta', registroAchados),
    etapa('dominio', statusDe(urlItens, dominioAchados), dominioAchados),
    etapa('receita', statusDe(cnpjItens, receitaAchados), receitaAchados),
    etapa('pix', statusDe(pixItens, pixAchados), pixAchados),
    etapa(
      'titularidade',
      titularidade.estado === 'divergente' ? 'alerta' : titularidade.estado === 'consistente' ? 'ok' : 'sem_dados',
      titAchados,
    ),
  ];

  // Evidence table: every signal, every combination and summary floor, and the ownership cross-check.
  const evidencias: Evidencia[] = [];
  const sinaisComFonte = [
    ...analise.sinais.texto.map((s) => ({ s, consulta: undefined as string | undefined })),
    ...analise.sinais.itens.flatMap((ss, i) => ss.map((s) => ({ s, consulta: analise.itens[i]?.consulta?.fonte }))),
  ];
  for (const { s, consulta } of sinaisComFonte) {
    evidencias.push({ categoria: CATEGORIA[s.grupo], fonte: fonteDoSinal(s, consulta), severidade: severidadeDoSinal(s), justificativa: s.motivo });
  }
  const combosVistos = new Set<string>();
  for (const m of [...analise.itens.flatMap((i) => i.motivos), ...analise.geral.motivos]) {
    const c = COMBOS.find((cc) => cc.motivo === m);
    if (c && !combosVistos.has(m)) {
      combosVistos.add(m);
      evidencias.push({ categoria: 'Combinação de sinais', fonte: FONTE_MOTOR, severidade: severidadeDoPiso(c.floor), justificativa: m });
    }
  }
  for (const f of [MIXED_MESSAGE, UNCONFIRMED]) {
    if (analise.geral.motivos.includes(f.motivo)) {
      evidencias.push({ categoria: 'Registro oficial', fonte: FONTE_MOTOR, severidade: severidadeDoPiso(f.floor), justificativa: f.motivo });
    }
  }
  if (sevTitularidade) {
    evidencias.push({ categoria: 'Titularidade Pix', fonte: FONTE_ANALISE, severidade: sevTitularidade, justificativa: titularidade.motivo });
  }
  // Dedupe identical rows (the same signal on two items) and sort by severity, worst first (stable).
  const vistos = new Set<string>();
  const evidenciasUnicas = evidencias
    .filter((e) => {
      const k = `${e.categoria}|${e.justificativa}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .map((e, i) => ({ e, i }))
    .sort((a, b) => RANK_SEV[b.e.severidade] - RANK_SEV[a.e.severidade] || a.i - b.i)
    .map((x) => x.e);

  const vereditos = analise.itens.map((i) => i.veredito);
  const risco = pisoTitularidade ? maxRisco(analise.geral.risco, pisoTitularidade) : analise.geral.risco;
  let lina = analise.geral.lina;
  if (trusted && risco !== analise.geral.risco) {
    // The ownership floor raised the band: Lina explains it with the same fixed templates.
    const situacao: Situacao = vereditos.every((v) => v === 'OFICIAL') ? 'so_oficial' : vereditos.includes('OFICIAL') ? 'misto' : 'nao_reconhecido';
    lina = linaMessage({ risco, situacao, pedeSeed: false, motivoPrincipal: titularidade.motivo });
  }
  const oficial =
    trusted && vereditos.length > 0 && vereditos.every((v) => v === 'OFICIAL') && risco === 'baixo' && titularidade.estado !== 'divergente';
  const estado: EstadoVeredito = !trusted ? 'NAO_FOI_POSSIVEL_CONFIRMAR' : oficial ? 'OFICIAL' : risco;

  const sig = (signedRegistry?.signature ?? null) as { kid?: unknown } | null;
  const rawKid = typeof sig?.kid === 'string' && sig.kid.length <= 64 ? sig.kid : null;

  const semHash = {
    veredito: { estado, risco, rotulo: ROTULO_VEREDITO[estado] },
    lina,
    etapas,
    titularidade,
    declarado,
    destinatario: recebedor?.view ?? null,
    evidencias: evidenciasUnicas,
    telefone: { informado: !!entrada.telefone, nota: NOTA_TELEFONE },
    registro: analise.registro,
    ...(analise.mensagem ? { mensagem: analise.mensagem } : {}),
    ...(analise.ficticio ||
    etapas.some((e) => e.achados.some((a) => a.fonte === FONTE_MUNDO)) ||
    evidenciasUnicas.some((e) => e.fonte === FONTE_MUNDO)
      ? { ficticio: true as const }
      : {}),
    auditoria: {
      algoritmo: 'SHA-256 do JSON canônico (sem o campo auditoria.sha256)' as const,
      emitidoEm: now.toISOString(),
      jobId: (opts.jobId ?? newJobId)(),
      registro: {
        versao: analise.registro.versao,
        kid: check.signatureValid ? PINNED_KID : rawKid,
        assinaturaValida: analise.registro.assinatura_valida,
        dentroDaValidade: analise.registro.dentro_da_validade,
      },
    },
  };
  // JSON round trip: drops undefined values so the hash matches exactly what is sent.
  const clean = JSON.parse(JSON.stringify(semHash)) as Omit<Investigacao, 'auditoria'> & {
    auditoria: Omit<Investigacao['auditoria'], 'sha256'>;
  };
  const sha = auditHash(clean);
  const resultado: Investigacao = { ...clean, auditoria: { ...clean.auditoria, sha256: sha } };
  return { resultado, analise };
}
