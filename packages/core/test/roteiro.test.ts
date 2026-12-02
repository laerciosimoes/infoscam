import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETAPAS, MODELOS, renderRoteiroMarkdown } from '../../../apps/web/app/incidente/roteiro';

const doc = readFileSync(resolve(__dirname, '../../../docs/roteiro-30-min.md'), 'utf8').replace(/\r\n/g, '\n');

describe('docs/roteiro-30-min.md', () => {
  it('is up to date with apps/web/app/incidente/roteiro.ts (run pnpm gen-roteiro)', () => {
    expect(doc).toBe(renderRoteiroMarkdown());
  });

  it('contains every step and every template title and text', () => {
    for (const e of ETAPAS) for (const p of e.passos) expect(doc).toContain(p.texto);
    for (const m of MODELOS) {
      expect(doc).toContain(m.titulo);
      expect(doc).toContain(m.texto);
    }
  });
});
