/** Writes apps/web/app/metricas/metricas.json by running the real engine over fixtures/casos (single source of /metricas). */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeMetricas, metricasLines, renderMetricasJson } from '../packages/core/src/casos';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web/app/metricas/metricas.json');
const { metricas, classificados } = await computeMetricas();
writeFileSync(out, renderMetricasJson(metricas));
console.log(metricasLines(metricas, classificados).join('\n'));
console.log(`gen-metricas: wrote ${out}`);
