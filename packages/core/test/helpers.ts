import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SignedRegistry } from '../src/registry/types';

const dir = resolve(__dirname, '../../../registry');

/** Fresh deep copy of the committed, signed registry. */
export function loadSigned(): SignedRegistry & { payload: Record<string, any> } {
  return {
    payload: JSON.parse(readFileSync(resolve(dir, 'registro.json'), 'utf8')),
    signature: JSON.parse(readFileSync(resolve(dir, 'registro.sig.json'), 'utf8')),
  };
}

/** A moment inside the committed registry's validity window. */
export const NOW = new Date('2026-12-01T12:00:00Z');
