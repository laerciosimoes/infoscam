import { SIGNALS, type Grupo, type Risco, type SignalId } from '../risk/engine';

/** One explainable piece of evidence. Weight and group come from the engine table. */
export interface Signal {
  id: SignalId;
  grupo: Grupo;
  peso: number;
  /** Short Portuguese explanation shown to the investor. */
  motivo: string;
  /** Minimum band forced by this signal alone (decisive rule). */
  decisivo?: Exclude<Risco, 'baixo'>;
}

export function makeSignal(id: SignalId, motivo: string): Signal {
  const spec: { grupo: Grupo; peso: number; decisivo?: Exclude<Risco, 'baixo'> } = SIGNALS[id];
  return spec.decisivo
    ? { id, grupo: spec.grupo, peso: spec.peso, motivo, decisivo: spec.decisivo }
    : { id, grupo: spec.grupo, peso: spec.peso, motivo };
}

const DAY_MS = 86_400_000;

/** Whole days between an ISO date and now; null if the date is unusable. */
export function daysSince(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  // Rounded: provider and analysis clocks may differ by a few milliseconds.
  return Math.max(0, Math.round((now.getTime() - t) / DAY_MS));
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
