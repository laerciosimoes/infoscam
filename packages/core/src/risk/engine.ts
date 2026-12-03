import type { Signal } from '../analyzers/signal';
import type { Veredito } from '../oracle';

/**
 * Risk engine: the single place for weights, group caps, bands and decisive rules.
 * Weights are initial baselines calibrated periodically
 * against the case set in fixtures/casos.
 */

export type Risco = 'baixo' | 'atencao' | 'perigo';
export type Grupo = 'cnpj' | 'dominio' | 'conteudo' | 'pix' | 'carteira';

/** Max points per group. Score = sum of capped groups, clamped to 0–100. */
export const GROUP_CAPS: Record<Grupo, number> = {
  cnpj: 20,
  dominio: 25,
  conteudo: 25,
  pix: 15,
  carteira: 15,
};

export interface SignalSpec {
  grupo: Grupo;
  peso: number;
  /** Minimum band this signal forces on its own, before any sum (decisive rule). */
  decisivo?: Exclude<Risco, 'baixo'>;
}

export const SIGNALS = {
  // Domain and infrastructure
  dominio_novo: { grupo: 'dominio', peso: 15 },
  dominio_certificado_novo: { grupo: 'dominio', peso: 5 },
  dominio_sem_dmarc: { grupo: 'dominio', peso: 5 },
  dominio_imita_oficial: { grupo: 'dominio', peso: 15 },
  dominio_homoglifo: { grupo: 'dominio', peso: 20, decisivo: 'atencao' },
  dominio_imita_marca: { grupo: 'dominio', peso: 20, decisivo: 'atencao' },
  dominio_tld_incomum: { grupo: 'dominio', peso: 5 },
  dominio_ip: { grupo: 'dominio', peso: 15, decisivo: 'atencao' },
  dominio_sem_consulta: { grupo: 'dominio', peso: 0 },
  registro_item_revogado: { grupo: 'dominio', peso: 30, decisivo: 'perigo' },
  // Company identity (CNPJ)
  cnpj_invalido: { grupo: 'cnpj', peso: 20, decisivo: 'atencao' },
  cnpj_baixado: { grupo: 'cnpj', peso: 20, decisivo: 'atencao' },
  cnpj_situacao_irregular: { grupo: 'cnpj', peso: 15, decisivo: 'atencao' },
  cnpj_recente: { grupo: 'cnpj', peso: 10 },
  cnpj_cnae_nao_financeiro: { grupo: 'cnpj', peso: 5 },
  cnpj_nome_divergente: { grupo: 'cnpj', peso: 10 },
  cnpj_sem_consulta: { grupo: 'cnpj', peso: 0 },
  // Payment (Pix)
  pix_chave_pessoa_fisica: { grupo: 'pix', peso: 15, decisivo: 'atencao' },
  pix_fora_do_registro: { grupo: 'pix', peso: 10 },
  pix_email_imita_oficial: { grupo: 'pix', peso: 15, decisivo: 'atencao' },
  brcode_crc_invalido: { grupo: 'pix', peso: 15, decisivo: 'atencao' },
  brcode_favorecido_divergente: { grupo: 'pix', peso: 15, decisivo: 'atencao' },
  brcode_sem_chave: { grupo: 'pix', peso: 10, decisivo: 'atencao' },
  // Message content
  texto_pede_seed: { grupo: 'conteudo', peso: 25, decisivo: 'perigo' }, // Regra 1
  texto_pede_senha_carteira: { grupo: 'conteudo', peso: 25, decisivo: 'perigo' }, // Regra 1
  texto_pede_codigo: { grupo: 'conteudo', peso: 25, decisivo: 'perigo' }, // account takeover, like Regra 1
  texto_pede_documento: { grupo: 'conteudo', peso: 15, decisivo: 'atencao' },
  texto_taxa_liberacao: { grupo: 'conteudo', peso: 15, decisivo: 'atencao' },
  texto_urgencia: { grupo: 'conteudo', peso: 10 },
  texto_ganho_garantido: { grupo: 'conteudo', peso: 10 },
  // Wallet / transaction (pre-sign check, wallet/assess.ts)
  carteira_aprovacao_ilimitada: { grupo: 'carteira', peso: 15, decisivo: 'perigo' }, // Regra 2
  carteira_operador_nft: { grupo: 'carteira', peso: 15, decisivo: 'perigo' }, // Regra 2
  carteira_permit: { grupo: 'carteira', peso: 5 },
  carteira_destino_desconhecido: { grupo: 'carteira', peso: 10, decisivo: 'atencao' },
  carteira_funcao_desconhecida: { grupo: 'carteira', peso: 10, decisivo: 'atencao' },
  carteira_aprovacao_ampla: { grupo: 'carteira', peso: 10, decisivo: 'atencao' },
  carteira_contrato_oficial: { grupo: 'carteira', peso: 0 },
} as const satisfies Record<string, SignalSpec>;

export type SignalId = keyof typeof SIGNALS;

/**
 * Combination rules: when every `all` signal (and at least one `any`, if given) is present, the band
 * is at least `floor`. `item` combos look at the signals of one item only (so two different links
 * never combine into "new domain that imitates"); `mensagem` combos look across the whole message.
 */
export interface Combo {
  scope: 'item' | 'mensagem';
  all: SignalId[];
  any?: SignalId[];
  floor: Exclude<Risco, 'baixo'>;
  motivo: string;
}

export const COMBOS: Combo[] = [
  { scope: 'item', all: ['dominio_novo', 'dominio_imita_oficial'], floor: 'perigo', motivo: 'domínio recém-criado que imita um domínio oficial' },
  { scope: 'item', all: ['dominio_novo', 'dominio_imita_marca'], floor: 'perigo', motivo: 'domínio recém-criado com o nome de um banco ou serviço conhecido' },
  { scope: 'item', all: ['dominio_novo', 'dominio_homoglifo'], floor: 'perigo', motivo: 'domínio recém-criado com letras trocadas' },
  { scope: 'item', all: ['cnpj_recente', 'cnpj_nome_divergente'], floor: 'atencao', motivo: 'empresa recém-aberta com nome diferente da marca' },
  { scope: 'item', all: ['cnpj_recente', 'cnpj_cnae_nao_financeiro'], floor: 'atencao', motivo: 'empresa recém-aberta fora do ramo financeiro' },
  {
    scope: 'mensagem',
    all: ['texto_taxa_liberacao'],
    any: ['pix_chave_pessoa_fisica', 'pix_fora_do_registro', 'pix_email_imita_oficial', 'brcode_favorecido_divergente'],
    floor: 'perigo',
    motivo: 'cobra taxa para liberar dinheiro e manda pagar a uma chave Pix fora do registro',
  },
];

/** Floor applied to the whole message when it mixes OFICIAL items with items outside the registry. */
export const MIXED_MESSAGE = { floor: 'atencao', motivo: 'a mensagem mistura dados oficiais com dados que não constam no registro' } as const;
/** Floor applied when the registry could not be trusted (fail-closed: never reads as legit). */
export const UNCONFIRMED = { floor: 'atencao', motivo: 'não foi possível confirmar com o registro oficial agora' } as const;

export const BANDS: { min: number; risco: Risco }[] = [
  { min: 70, risco: 'perigo' },
  { min: 30, risco: 'atencao' },
  { min: 0, risco: 'baixo' },
];

export const RANK: Record<Risco, number> = { baixo: 0, atencao: 1, perigo: 2 };

export function maxRisco(...r: Risco[]): Risco {
  return r.reduce<Risco>((a, b) => (RANK[b] > RANK[a] ? b : a), 'baixo');
}

export function bandFor(score: number): Risco {
  return BANDS.find((b) => score >= b.min)?.risco ?? 'baixo';
}

/** Sum of per-group points, each group capped, total clamped to 0–100. */
export function cappedScore(signals: readonly Signal[]): number {
  const perGroup = new Map<Grupo, number>();
  for (const s of signals) perGroup.set(s.grupo, (perGroup.get(s.grupo) ?? 0) + Math.max(0, s.peso));
  let total = 0;
  for (const [g, pts] of perGroup) total += Math.min(GROUP_CAPS[g], pts);
  return Math.max(0, Math.min(100, total));
}

export interface Scored {
  /** Internal only: never exposed by the public API. */
  score: number;
  risco: Risco;
  /** Explanations added by combination rules. */
  motivos: string[];
}

/** Decisive floors and combinations (of the given scope), then the band of the capped sum; the worst wins. */
export function scoreSignals(signals: readonly Signal[], scope: Combo['scope'] = 'item'): Scored {
  const score = cappedScore(signals);
  let risco = bandFor(score);
  for (const s of signals) if (s.decisivo) risco = maxRisco(risco, s.decisivo);
  const ids = new Set(signals.map((s) => s.id));
  const motivos: string[] = [];
  for (const c of COMBOS) {
    if (c.scope === scope && c.all.every((id) => ids.has(id)) && (!c.any || c.any.some((id) => ids.has(id)))) {
      risco = maxRisco(risco, c.floor);
      motivos.push(c.motivo);
    }
  }
  return { score, risco, motivos };
}

/** Regra 3: an OFICIAL item is low risk by definition; its heuristics are informational only. */
export function scoreItem(veredito: Veredito, signals: readonly Signal[]): Scored {
  if (veredito === 'OFICIAL') return { score: 0, risco: 'baixo', motivos: [] };
  return scoreSignals(signals);
}

export interface SummaryInput {
  itens: { veredito: Veredito; signals: readonly Signal[]; risco: Risco }[];
  /** Signals about the message text as a whole (conteúdo group). */
  textSignals: readonly Signal[];
  /** The signed registry could not be trusted: never read as baixo, even with no items. */
  registroNaoConfirmado?: boolean;
}

/**
 * Message-level risk: the capped sum over the text and every non-OFICIAL item, decisive floors
 * and cross-item combos over the same signals, and never better than the worst item (whose own
 * item-scope combos are already in its band).
 */
export function summarize(input: SummaryInput): Scored {
  const considered = input.itens.filter((i) => i.veredito !== 'OFICIAL');
  const all = [...input.textSignals, ...considered.flatMap((i) => i.signals)];
  const base = scoreSignals(all, 'mensagem');
  let risco = maxRisco(base.risco, ...considered.map((i) => i.risco));
  const motivos = [...base.motivos];

  const hasOfficial = input.itens.some((i) => i.veredito === 'OFICIAL');
  if (input.registroNaoConfirmado || input.itens.some((i) => i.veredito === 'NAO_FOI_POSSIVEL_CONFIRMAR')) {
    risco = maxRisco(risco, UNCONFIRMED.floor);
    motivos.push(UNCONFIRMED.motivo);
  } else if (hasOfficial && considered.length > 0) {
    risco = maxRisco(risco, MIXED_MESSAGE.floor);
    motivos.push(MIXED_MESSAGE.motivo);
  }
  return { score: base.score, risco, motivos };
}
