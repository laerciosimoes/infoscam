import { describe, expect, it } from 'vitest';
import { classify, classifyTx, computeMetricas, loadCasos, loadCasosTx, META, metricasLines } from '../src/casos';
import { RANK } from '../src/risk/engine';

/**
 * Case set (briefing quality target): detection of at least 90% on malicious cases and
 * at most 2% false positives on legitimate ones. A case counts as "flagged" when the
 * message-level band is atenção or perigo. Loaders and metrics: src/casos.ts.
 */

const legitimos = loadCasos('legitimos');
const maliciosos = loadCasos('maliciosos');
const txLegitimas = loadCasosTx('legitimas');
const txMaliciosas = loadCasosTx('maliciosas');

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
    const { metricas, classificados } = await computeMetricas();
    console.log(metricasLines(metricas, classificados).join('\n'));
    const { total } = metricas;
    expect((100 * total.detectados) / total.maliciosos).toBeGreaterThanOrEqual(META.deteccaoMinPct);
    expect((100 * total.falsosPositivos) / total.legitimos).toBeLessThanOrEqual(META.falsosPositivosMaxPct);
  });
});

describe('casos difíceis (erros conhecidos, publicados em /metricas)', () => {
  it('every hard case explains the consequence of the error', async () => {
    const { metricas } = await computeMetricas();
    expect(metricas.dificeis.casos.length).toBeGreaterThanOrEqual(4);
    for (const c of metricas.dificeis.casos) expect(c.consequencia.length, c.id).toBeGreaterThan(40);
  });

  it('a hard case the engine starts getting right must move to the main set', async () => {
    const { metricas } = await computeMetricas();
    const acertos = metricas.dificeis.casos.filter((c) => c.acertou).map((c) => c.id);
    expect(acertos, 'move these to fixtures/casos/{legitimos,maliciosos}').toEqual([]);
  });
});
