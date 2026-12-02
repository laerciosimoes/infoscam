/**
 * Runs the InfoScam Security Lab before/after suite and writes:
 * - apps/web/app/laboratorio/lab-evidencias.json
 * - docs/relatorio-laboratorio.md
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderLabMarkdown, runSecurityLabSuite } from '../packages/security-lab/src/runner';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const jsonPath = resolve(root, 'apps/web/app/laboratorio/lab-evidencias.json');
const mdPath = resolve(root, 'docs/relatorio-laboratorio.md');

const report = runSecurityLabSuite();
mkdirSync(dirname(jsonPath), { recursive: true });
writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(mdPath, renderLabMarkdown(report));
console.log(
  `gen-lab: ${report.exploradasAntes}/${report.totalFalhas} exploradas antes, ` +
    `${report.corrigidasDepois}/${report.totalFalhas} corrigidas e testadas depois`,
);
