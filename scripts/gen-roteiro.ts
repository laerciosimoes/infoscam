/** Writes docs/roteiro-30-min.md from apps/web/app/incidente/roteiro.ts (single source of the runbook). */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRoteiroMarkdown } from '../apps/web/app/incidente/roteiro';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/roteiro-30-min.md');
writeFileSync(out, renderRoteiroMarkdown());
console.log(`gen-roteiro: wrote ${out}`);
