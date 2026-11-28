import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../src/analyze';
import { createFixtureProvider } from '../src/providers/fixture';
import { RANK, type Risco } from '../src/risk/engine';
import { assessTransaction } from '../src/wallet/assess';
import { parseTxRequest } from '../src/wallet/request';
import { loadSigned, NOW } from './helpers';

/**
 * Case set (briefing quality target): detection > 90% on malicious cases and
 * false positives < 2% on legitimate ones. A case counts as "flagged" when the
 * message-level band is atenção or perigo.
 */

interface Caso {
  id: string;
  descricao: string;
  entrada: string;
  esperado: { risco: Risco };
}

const root = resolve(__dirname, '../../../fixtures/casos');

function load(kind: 'legitimos' | 'maliciosos'): Caso[] {
  const dir = resolve(root, kind);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ id: `${kind}/${f.replace(/\.json$/, '')}`, ...JSON.parse(readFileSync(resolve(dir, f), 'utf8')) }));
}

/** Wallet pre-sign cases: `entrada` is the body of POST /api/transacao/decodificar. */
interface CasoTx {
  id: string;
  descricao: string;
  entrada: unknown;
  esperado: { risco: Risco };
}

function loadTx(kind: 'legitimas' | 'maliciosas'): CasoTx[] {
  const dir = resolve(root, 'transacoes', kind);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ id: `transacoes/${kind}/${f.replace(/\.json$/, '')}`, ...JSON.parse(readFileSync(resolve(dir, f), 'utf8')) }));
}

const legitimos = load('legitimos');
const maliciosos = load('maliciosos');
const txLegitimas = loadTx('legitimas');
const txMaliciosas = loadTx('maliciosas');
const provider = createFixtureProvider({ now: () => NOW });

interface Classified {
  caso: { id: string; esperado: { risco: Risco } };
  risco: Risco;
  flagged: boolean;
  pontuacao: number;
}

async function classify(c: Caso): Promise<Classified> {
  const r = await analyzeInput(c.entrada, loadSigned(), NOW, provider);
  return { caso: c, risco: r.geral.risco, flagged: r.geral.risco !== 'baixo', pontuacao: r.pontuacao.geral };
}

function classifyTx(c: CasoTx): Classified {
  const p = parseTxRequest(JSON.stringify(c.entrada));
  if (!p.ok) throw new Error(`${c.id}: invalid request (${p.erro})`);
  const r = assessTransaction(p.input, loadSigned(), NOW);
  return { caso: c, risco: r.risco, flagged: r.risco !== 'baixo', pontuacao: r.pontuacao };
}

const pct = (n: number, d: number) => (d === 0 ? 0 : (100 * n) / d);

describe('case set', () => {
  it('has at least 6 legitimate and 6 malicious cases', () => {
    expect(legitimos.length).toBeGreaterThanOrEqual(6);
    expect(maliciosos.length).toBeGreaterThanOrEqual(6);
  });

  it.each(maliciosos.map((c) => [c.id, c] as const))('%s is at least as risky as expected', async (_id, c) => {
    const { risco } = await classify(c);
    expect(RANK[risco]).toBeGreaterThanOrEqual(RANK[c.esperado.risco]);
  });

  it.each(legitimos.map((c) => [c.id, c] as const))('%s gets exactly the expected band', async (_id, c) => {
    const { risco } = await classify(c);
    expect(risco).toBe(c.esperado.risco);
  });

  it('has at least 4 legitimate and 4 malicious transactions', () => {
    expect(txLegitimas.length).toBeGreaterThanOrEqual(4);
    expect(txMaliciosas.length).toBeGreaterThanOrEqual(4);
  });

  it.each(txMaliciosas.map((c) => [c.id, c] as const))('%s is at least as risky as expected', (_id, c) => {
    expect(RANK[classifyTx(c).risco]).toBeGreaterThanOrEqual(RANK[c.esperado.risco]);
  });

  it.each(txLegitimas.map((c) => [c.id, c] as const))('%s gets exactly the expected band', (_id, c) => {
    expect(classifyTx(c).risco).toBe(c.esperado.risco);
  });

  it('meets the MVP target: detection ≥ 90%, false positives ≤ 2%', async () => {
    const msgLeg = await Promise.all(legitimos.map(classify));
    const msgMal = await Promise.all(maliciosos.map(classify));
    const txLeg = txLegitimas.map(classifyTx);
    const txMal = txMaliciosas.map(classifyTx);
    const leg = [...msgLeg, ...txLeg];
    const mal = [...msgMal, ...txMal];
    const detected = mal.filter((x) => x.flagged).length;
    const falsePos = leg.filter((x) => x.flagged).length;
    const all = [...leg, ...mal];
    const exact = all.filter((x) => x.risco === x.caso.esperado.risco).length;

    const detection = pct(detected, mal.length);
    const fpRate = pct(falsePos, leg.length);
    const lines = [
      `[casos] maliciosos: ${detected}/${mal.length} detectados (${detection.toFixed(1)}%)`,
      `[casos] legítimos: ${falsePos}/${leg.length} falsos positivos (${fpRate.toFixed(1)}%)`,
      `[casos]   mensagens: ${msgMal.filter((x) => x.flagged).length}/${msgMal.length} detectadas, ${msgLeg.filter((x) => x.flagged).length}/${msgLeg.length} falsos positivos`,
      `[casos]   transações: ${txMal.filter((x) => x.flagged).length}/${txMal.length} detectadas, ${txLeg.filter((x) => x.flagged).length}/${txLeg.length} falsos positivos`,
      `[casos] faixa exata: ${exact}/${all.length}`,
      ...all
        .filter((x) => x.risco !== x.caso.esperado.risco)
        .map((x) => `[casos]   divergente ${x.caso.id}: esperado ${x.caso.esperado.risco}, obtido ${x.risco} (${x.pontuacao})`),
    ];
    console.log(lines.join('\n'));

    expect(detection).toBeGreaterThanOrEqual(90);
    expect(fpRate).toBeLessThanOrEqual(2);
  });
});
