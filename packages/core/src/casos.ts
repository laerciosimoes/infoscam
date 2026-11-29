/**
 * Case set (briefing quality target): loaders, classification and metrics, shared by
 * test/casos.test.ts, test/metricas.test.ts and scripts/gen-metricas.ts (which writes
 * apps/web/app/metricas/metricas.json). Node-only (fs + path): exported as @pegafraude/core/casos,
 * never from the package index.
 *
 * Detection: a malicious case counts as detected when its band is atenção or perigo. False
 * positive: a legitimate case whose band is not baixo. Internal scores never leave this module.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeInput } from './analyze';
import { createFixtureProvider } from './providers/fixture';
import type { SignedRegistry } from './registry/types';
import type { Risco } from './risk/engine';
import { assessTransaction } from './wallet/assess';
import { parseTxRequest } from './wallet/request';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const casosDir = resolve(repoRoot, 'fixtures/casos');
const registryDir = resolve(repoRoot, 'registry');

/** A fixed moment inside the committed registry's validity window (tests and metrics never depend on the clock). */
export const NOW = new Date('2026-12-01T12:00:00Z');

/** Fresh deep copy of the committed, signed registry. */
export function loadSigned(): SignedRegistry & { payload: Record<string, any> } {
  return {
    payload: JSON.parse(readFileSync(resolve(registryDir, 'registro.json'), 'utf8')),
    signature: JSON.parse(readFileSync(resolve(registryDir, 'registro.sig.json'), 'utf8')),
  };
}

export interface Caso {
  id: string;
  descricao: string;
  entrada: string;
  esperado: { risco: Risco };
}

/** Wallet pre-sign cases: `entrada` is the body of POST /api/transacao/decodificar. */
export interface CasoTx {
  id: string;
  descricao: string;
  entrada: unknown;
  esperado: { risco: Risco };
}

function readDir<T>(dir: string, prefix: string): T[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ id: `${prefix}/${f.replace(/\.json$/, '')}`, ...JSON.parse(readFileSync(resolve(dir, f), 'utf8')) }) as T);
}

export function loadCasos(kind: 'legitimos' | 'maliciosos'): Caso[] {
  return readDir<Caso>(resolve(casosDir, kind), kind);
}

export function loadCasosTx(kind: 'legitimas' | 'maliciosas'): CasoTx[] {
  return readDir<CasoTx>(resolve(casosDir, 'transacoes', kind), `transacoes/${kind}`);
}

export interface Classified {
  caso: { id: string; descricao: string; esperado: { risco: Risco } };
  risco: Risco;
  flagged: boolean;
  /** Internal score: for test diagnostics only, never published. */
  pontuacao: number;
}

const provider = createFixtureProvider({ now: () => NOW });

export async function classify(c: Caso): Promise<Classified> {
  const r = await analyzeInput(c.entrada, loadSigned(), NOW, provider);
  return { caso: c, risco: r.geral.risco, flagged: r.geral.risco !== 'baixo', pontuacao: r.pontuacao.geral };
}

export function classifyTx(c: CasoTx): Classified {
  const p = parseTxRequest(JSON.stringify(c.entrada));
  if (!p.ok) throw new Error(`${c.id}: invalid request (${p.erro})`);
  const r = assessTransaction(p.input, loadSigned(), NOW);
  return { caso: c, risco: r.risco, flagged: r.risco !== 'baixo', pontuacao: r.pontuacao };
}

const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((1000 * n) / d) / 10);

export interface Contagem {
  /** Malicious cases detected / malicious cases. */
  detectados: number;
  maliciosos: number;
  /** Legitimate cases flagged / legitimate cases. */
  falsosPositivos: number;
  legitimos: number;
}

export interface LinhaCaso {
  id: string;
  descricao: string;
  tipo: 'mensagem' | 'transacao';
  grupo: 'legitimo' | 'malicioso';
  esperado: Risco;
  obtido: Risco;
}

/** Everything /metricas publishes. Deterministic (fixed NOW, sorted files): no timestamps, no scores. */
export interface Metricas {
  dataReferencia: string;
  meta: { deteccaoMinPct: number; falsosPositivosMaxPct: number };
  deteccaoPct: number;
  falsosPositivosPct: number;
  faixaExata: { iguais: number; total: number };
  total: Contagem;
  mensagens: Contagem;
  transacoes: Contagem;
  casos: LinhaCaso[];
}

export const META = { deteccaoMinPct: 90, falsosPositivosMaxPct: 2 } as const;

function contar(leg: Classified[], mal: Classified[]): Contagem {
  return {
    detectados: mal.filter((x) => x.flagged).length,
    maliciosos: mal.length,
    falsosPositivos: leg.filter((x) => x.flagged).length,
    legitimos: leg.length,
  };
}

/** Runs the real engine over fixtures/casos. Also returns the classified cases (with scores) for diagnostics. */
export async function computeMetricas(): Promise<{ metricas: Metricas; classificados: Classified[] }> {
  const msgLeg = await Promise.all(loadCasos('legitimos').map(classify));
  const msgMal = await Promise.all(loadCasos('maliciosos').map(classify));
  const txLeg = loadCasosTx('legitimas').map(classifyTx);
  const txMal = loadCasosTx('maliciosas').map(classifyTx);
  const total = contar([...msgLeg, ...txLeg], [...msgMal, ...txMal]);
  const all = [...msgLeg, ...msgMal, ...txLeg, ...txMal];
  const linha = (tipo: LinhaCaso['tipo'], grupo: LinhaCaso['grupo']) => (x: Classified): LinhaCaso => ({
    id: x.caso.id,
    descricao: x.caso.descricao,
    tipo,
    grupo,
    esperado: x.caso.esperado.risco,
    obtido: x.risco,
  });
  return {
    classificados: all,
    metricas: {
      dataReferencia: NOW.toISOString(),
      meta: { ...META },
      deteccaoPct: pct(total.detectados, total.maliciosos),
      falsosPositivosPct: pct(total.falsosPositivos, total.legitimos),
      faixaExata: { iguais: all.filter((x) => x.risco === x.caso.esperado.risco).length, total: all.length },
      total,
      mensagens: contar(msgLeg, msgMal),
      transacoes: contar(txLeg, txMal),
      casos: [
        ...msgMal.map(linha('mensagem', 'malicioso')),
        ...msgLeg.map(linha('mensagem', 'legitimo')),
        ...txMal.map(linha('transacao', 'malicioso')),
        ...txLeg.map(linha('transacao', 'legitimo')),
      ],
    },
  };
}

/** The lines `pnpm test` prints: the same numbers /metricas shows. */
export function metricasLines(m: Metricas, classificados: Classified[] = []): string[] {
  const { total: t, mensagens: msg, transacoes: tx } = m;
  return [
    `[casos] maliciosos: ${t.detectados}/${t.maliciosos} detectados (${m.deteccaoPct.toFixed(1)}%)`,
    `[casos] legítimos: ${t.falsosPositivos}/${t.legitimos} falsos positivos (${m.falsosPositivosPct.toFixed(1)}%)`,
    `[casos]   mensagens: ${msg.detectados}/${msg.maliciosos} detectadas, ${msg.falsosPositivos}/${msg.legitimos} falsos positivos`,
    `[casos]   transações: ${tx.detectados}/${tx.maliciosos} detectadas, ${tx.falsosPositivos}/${tx.legitimos} falsos positivos`,
    `[casos] faixa exata: ${m.faixaExata.iguais}/${m.faixaExata.total}`,
    ...classificados
      .filter((x) => x.risco !== x.caso.esperado.risco)
      .map((x) => `[casos]   divergente ${x.caso.id}: esperado ${x.caso.esperado.risco}, obtido ${x.risco} (${x.pontuacao})`),
  ];
}

/** The committed JSON, byte for byte. */
export function renderMetricasJson(m: Metricas): string {
  return `${JSON.stringify(m, null, 2)}\n`;
}
