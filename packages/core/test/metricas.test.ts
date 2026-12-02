import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeMetricas, renderMetricasJson } from '../src/casos';

const path = resolve(__dirname, '../../../apps/web/app/metricas/metricas.json');

describe('apps/web/app/metricas/metricas.json', () => {
  it('is up to date with the engine and fixtures/casos (run pnpm gen-metricas)', async () => {
    const committed = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    const { metricas } = await computeMetricas();
    expect(committed, 'metricas.json is stale: run pnpm gen-metricas').toBe(renderMetricasJson(metricas));
  });

  it('never publishes internal scores', () => {
    expect(readFileSync(path, 'utf8')).not.toMatch(/pontuacao|score/i);
  });
});
