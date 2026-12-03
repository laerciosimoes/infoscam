import { deriveBrand, mentionsBrand, type Brand } from './analyzers/brand';
import { sanitizeMerchantName } from './analyzers/brcode';
import { cnpjSignals } from './analyzers/cnpj';
import { domainSignals, findLookalike } from './analyzers/domain';
import { pixSignals } from './analyzers/pix';
import { makeSignal, type Signal } from './analyzers/signal';
import { textSignals } from './analyzers/text';
import type { Entity } from './detect/extract';
import { normalizeLinkHost } from './detect/normalize';
import { linaMessage, type Situacao } from './lina/templates';
import { runOracle, type OracleOptions, type OracleResult, type ResultItem } from './oracle';
import { FONTE_DEMO } from './providers/fixture';
import type { CnpjInfo, DomainInfo, WorldProvider } from './providers/types';
import type { SignedRegistry } from './registry/types';
import { maxRisco, MIXED_MESSAGE, scoreItem, summarize, UNCONFIRMED, type Risco } from './risk/engine';

export interface AnalyzedItem extends ResultItem {
  /** Heuristic band for items that are not OFICIAL (Regra 3: OFICIAL items carry none). */
  risco?: Risco;
  /** What an outside source said about this link or CNPJ, and which source answered. */
  consulta?: { fonte: string; resumo: string };
}

export interface AnalysisResult {
  itens: AnalyzedItem[];
  geral: { risco: Risco; lina: string; motivos: string[] };
  registro: OracleResult['registro'];
  mensagem?: string;
  /**
   * True when the answer rests on the fictional demo world: the demo company's signed registry (its
   * name, OFICIAL or revoked items, session codes, communications), a reserved .example address, or
   * a fact from the demo fixtures. Absent when everything checked is real.
   */
  ficticio?: true;
  /** Internal only (tests, metrics). Never sent to the public: use publicAnalysis(). */
  pontuacao: { geral: number; itens: (number | null)[] };
  /**
   * Internal only (the analyst view derives each evidence row's severity from them). Carries the
   * signal weights, so it never leaves the server either: publicAnalysis() strips it.
   */
  sinais: { texto: Signal[]; itens: Signal[][] };
}

export type PublicAnalysis = Omit<AnalysisResult, 'pontuacao' | 'sinais'>;

export interface AnalyzeOptions extends OracleOptions {
  /** Timeout per provider lookup. Default 3 s. */
  lookupTimeoutMs?: number;
  /** Total budget for all lookups of one request. Default 8 s. */
  totalBudgetMs?: number;
}

export const LOOKUP_TIMEOUT_MS = 3000;
export const TOTAL_BUDGET_MS = 8000;
/** Provider lookups per request; extra entities get the "não foi possível consultar" path. */
export const MAX_LOOKUPS = 25;

/** Runs one lookup with a hard timeout (also used by investigate()). Timeout, error or unknown entity all become null. */
export async function lookupWithin<T>(fn: (signal: AbortSignal) => Promise<T | null>, ms: number): Promise<T | null> {
  if (ms <= 0) return null;
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      ac.abort();
      resolve(null);
    }, ms);
  });
  try {
    // Promise.resolve().then(): a provider that throws synchronously is caught like a rejection.
    const call = Promise.resolve()
      .then(() => fn(ac.signal))
      .catch(() => null);
    return await Promise.race([call, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function dedupe(xs: string[]): string[] {
  return [...new Set(xs)];
}

function itemSignals(
  entity: Entity,
  facts: { domain?: DomainInfo | null; cnpj?: CnpjInfo | null },
  brand: Brand,
  now: Date,
  brandClaimed: boolean,
): Signal[] {
  switch (entity.tipo) {
    case 'link':
      return domainSignals(entity.value, facts.domain ?? null, brand, now);
    case 'cnpj':
      return cnpjSignals(entity.valid === true, facts.cnpj ?? null, brand, now, brandClaimed);
    case 'pix':
      return pixSignals(entity, brand);
    case 'carteira':
    case 'codigo':
    case 'comunicado':
      return []; // wallet/transaction analysis comes in a later spec
  }
}

function brcodeNote(entity: Entity): string[] {
  const b = entity.brcode;
  if (!b) return [];
  return [b.merchantName ? `lido de um Pix copia-e-cola (favorecido: "${sanitizeMerchantName(b.merchantName)}")` : 'lido de um Pix copia-e-cola'];
}

/** A link or e-mail Pix key whose domain imitates an official one. */
function hasLookalike(entities: Entity[], brand: Brand): boolean {
  return entities.some((e) => {
    const host = e.tipo === 'link' ? e.value : e.tipo === 'pix' && e.pixKind === 'email' ? normalizeLinkHost(e.value.split('@')[1] ?? '') : null;
    return !!host && !!findLookalike(host, brand);
  });
}

/** The strongest explanation: a fired combination first, then the heaviest decisive signal. */
function mainReason(combos: string[], signals: Signal[]): string | undefined {
  if (combos[0]) return combos[0];
  const ranked = signals
    .filter((s) => s.peso > 0)
    .sort((a, b) => Number(!!b.decisivo) - Number(!!a.decisivo) || b.peso - a.peso);
  return ranked[0]?.motivo;
}

/**
 * Full analysis: the oracle decides OFICIAL (fail-closed, Regra 3), then every item that is
 * not OFICIAL goes through the analyzers, the risk engine and Lina. Provider lookups run in
 * parallel with a per-lookup timeout and a total budget; a missing fact never makes an item
 * OFICIAL, it only adds an informational "não foi possível consultar" reason.
 */
export async function analyzeInput(
  text: string,
  signedRegistry: SignedRegistry,
  now: Date,
  provider: WorldProvider,
  opts: AnalyzeOptions = {},
): Promise<AnalysisResult> {
  const lookupMs = opts.lookupTimeoutMs ?? LOOKUP_TIMEOUT_MS;
  const deadline = Date.now() + (opts.totalBudgetMs ?? TOTAL_BUDGET_MS);
  const remaining = () => Math.min(lookupMs, deadline - Date.now());

  const { result: oracle, entities, check } = runOracle(text, signedRegistry, now, {
    sessionSecret: opts.sessionSecret,
    minRegistryVersion: opts.minRegistryVersion,
  });
  const trusted = check.ok && !!check.payload;
  const brand = deriveBrand(trusted ? (check.payload ?? null) : null);
  // The message presents itself as the brand: names it, or uses a lookalike domain/e-mail.
  const brandClaimed = mentionsBrand(text, brand) || hasLookalike(entities, brand);

  // Provider lookups for non-OFICIAL links and valid CNPJs, all in parallel.
  let lookups = 0;
  const facts = await Promise.all(
    oracle.itens.map(async (item, i) => {
      const e = entities[i];
      if (!e || item.veredito === 'OFICIAL') return {};
      if (e.tipo !== 'link' && !(e.tipo === 'cnpj' && e.valid)) return {};
      if (++lookups > MAX_LOOKUPS) return {};
      if (e.tipo === 'link') return { domain: await lookupWithin((s) => provider.domainInfo(e.value, s), remaining()) };
      return { cnpj: await lookupWithin((s) => provider.cnpjInfo(e.value, s), remaining()) };
    }),
  );

  const scoredItems = oracle.itens.map((item, i) => {
    const e = entities[i];
    if (item.veredito === 'OFICIAL') {
      return { item: item as AnalyzedItem, signals: [] as Signal[], score: null as number | null, risco: 'baixo' as Risco, combos: [] as string[] };
    }
    let signals: Signal[] = [];
    let extra: string[] = [];
    // A revoked value was official once: scammers reuse it precisely because it looks familiar.
    let floor: Risco = item.revogado ? 'atencao' : 'baixo';
    try {
      if (!e) throw new Error('entity/item mismatch');
      signals = itemSignals(e, facts[i] ?? {}, brand, now, brandClaimed);
      if (item.revogado) {
        signals.unshift(makeSignal('registro_item_revogado', item.motivos[0] ?? 'item revogado no registro oficial'));
      }
      extra = brcodeNote(e);
    } catch {
      floor = 'atencao';
      extra = ['não foi possível analisar este item'];
    }
    const s = scoreItem(item.veredito, signals);
    const risco = maxRisco(s.risco, floor);
    const motivos = dedupe([...item.motivos, ...extra, ...signals.map((x) => x.motivo), ...s.motivos]);
    const consulta = describeLookup(facts[i] ?? {});
    return { item: { ...item, motivos, risco, ...(consulta ? { consulta } : {}) }, signals, score: s.score, risco, combos: s.motivos };
  });

  const txt = textSignals(text);
  const summary = summarize({
    itens: scoredItems.map((x) => ({ veredito: x.item.veredito, signals: x.signals, risco: x.risco })),
    textSignals: txt,
    registroNaoConfirmado: !trusted,
  });

  const vereditos = oracle.itens.map((i) => i.veredito);
  let situacao: Situacao;
  // Only an untrusted registry silences the per-item story; a single uncheckable item (e.g. a live
  // session code without the server secret) is just one more item outside the registry, and the
  // summary already keeps the message at least atenção for it.
  if (!trusted) situacao = 'nao_confirmado';
  else if (vereditos.length === 0) situacao = 'sem_itens';
  else if (vereditos.every((v) => v === 'OFICIAL')) situacao = 'so_oficial';
  else if (vereditos.includes('OFICIAL')) situacao = 'misto';
  else situacao = 'nao_reconhecido';

  const considered = [...txt, ...scoredItems.flatMap((x) => x.signals)];
  const pedeSeed = txt.some((s) => s.id === 'texto_pede_seed' || s.id === 'texto_pede_senha_carteira');
  const lina = linaMessage({
    risco: summary.risco,
    situacao,
    pedeSeed,
    pedeCodigo: txt.some((s) => s.id === 'texto_pede_codigo'),
    motivoPrincipal: mainReason(
      [
        ...scoredItems.filter((x) => x.risco === summary.risco).flatMap((x) => x.combos),
        ...summary.motivos.filter((m) => m !== MIXED_MESSAGE.motivo && m !== UNCONFIRMED.motivo),
      ],
      considered,
    ),
    // Name the brand only when the message claims it or carries official items.
    empresa: brandClaimed || vereditos.includes('OFICIAL') ? brand.displayName : undefined,
  });

  const result: AnalysisResult = {
    itens: scoredItems.map((x) => x.item),
    geral: {
      risco: summary.risco,
      lina,
      motivos: dedupe([...txt.map((s) => s.motivo), ...scoredItems.flatMap((x) => x.combos), ...summary.motivos]),
    },
    registro: oracle.registro,
    pontuacao: { geral: summary.score, itens: scoredItems.map((x) => x.score) },
    sinais: { texto: txt, itens: scoredItems.map((x) => x.signals) },
  };
  if (oracle.mensagem) result.mensagem = oracle.mensagem;
  if (
    brandClaimed ||
    result.itens.some(
      (i) =>
        i.veredito === 'OFICIAL' ||
        i.revogado ||
        i.tipo === 'codigo' ||
        i.tipo === 'comunicado' ||
        /\.example\b/i.test(i.valor) ||
        i.consulta?.fonte === FONTE_DEMO,
    )
  ) {
    result.ficticio = true;
  }
  return result;
}

/** dd/mm/aaaa from an ISO date (UTC, as stored). */
const dataBR = (iso: string): string => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

/** One-line, user-facing summary of a lookup that answered; null when nothing was found. */
function describeLookup(f: { domain?: DomainInfo | null; cnpj?: CnpjInfo | null }): AnalyzedItem['consulta'] | null {
  if (f.domain?.registeredAt) {
    return { fonte: f.domain.fonte ?? 'consulta externa', resumo: `domínio registrado em ${dataBR(f.domain.registeredAt)}` };
  }
  if (f.cnpj) {
    const nome = f.cnpj.nomeFantasia ? `${f.cnpj.razaoSocial} (${f.cnpj.nomeFantasia})` : f.cnpj.razaoSocial;
    return {
      fonte: f.cnpj.fonte ?? 'consulta externa',
      resumo: `${nome} · ${f.cnpj.situacao} · aberta em ${dataBR(f.cnpj.abertura)}`,
    };
  }
  return null;
}

/** What the public API may send: everything except the numeric score and the weighted signals. */
export function publicAnalysis(r: AnalysisResult): PublicAnalysis {
  const { pontuacao: _omit, sinais: _signals, ...rest } = r;
  return rest;
}
