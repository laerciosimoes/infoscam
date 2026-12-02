import { chainEvent, verifyChainState } from './chain';
import { LIMIARES, type Incidente, type SentinelEvent } from './events';
import type { Ocorrencia, SentinelSnapshot } from './detector';

/**
 * Shared Sentinel log (pure part). Every server instance keeps its own detector and windows;
 * only the resulting events and incidents are mirrored to one shared store (Upstash Redis in
 * production) so that every instance shows the same log. The store only offers two atomic
 * primitives (compare-and-append for events, compare-and-set for the incident list); the
 * chaining, retry and merge logic lives here so it can be tested without Redis.
 */

/** An incident as kept in the shared store, with its dedupe key. */
export interface RegistroIncidente {
  chave: string;
  inc: Incidente;
}

/** The whole shared state, read atomically. */
export interface SharedState {
  eventos: SentinelEvent[];
  /** Newest hash ever appended (GENESIS_HASH when empty). */
  head: string;
  /** Events ever appended. */
  total: number;
  /** Oldest first. */
  incidentes: RegistroIncidente[];
}

export type AppendResult = { ok: true } | { ok: false; head: string };

/** The two atomic primitives (plus a read) a shared store must offer. */
export interface SharedLogBackend {
  /** Appends `events` (already chained onto `expectedPrev`) only if the stored head is `expectedPrev`; keeps the newest `maxLen`. */
  appendIfHead(expectedPrev: string, events: SentinelEvent[], maxLen: number): Promise<AppendResult>;
  /** The incident list and an opaque version for compare-and-set. */
  readIncidents(): Promise<{ version: string; registros: RegistroIncidente[] }>;
  /** Writes the list only if the version is still `version`. */
  writeIncidentsIf(version: string, registros: RegistroIncidente[]): Promise<boolean>;
  read(): Promise<SharedState>;
}

/** Retries after the first attempt, for both appends and incident upserts. */
export const MAX_RETRIES = 3;

/** Rules whose incident is one global problem, whoever triggered it (same as the detector). */
const REGRAS_GLOBAIS: ReadonlySet<Incidente['regra']> = new Set(['registro_nao_confiavel', 'limiter_indisponivel']);

/** Dedupe key: rule + ipHash (or `*` for global rules) + simulado. Matches the detector's keys. */
export function incidentKey(inc: Pick<Incidente, 'regra' | 'ipHash' | 'simulado'>): string {
  return `${inc.regra}|${REGRAS_GLOBAIS.has(inc.regra) ? '*' : inc.ipHash}|${inc.simulado === true}`;
}

/** Re-links an event onto a new head (same body, new prevHash and hash). */
export function rechain(head: string, event: SentinelEvent): SentinelEvent {
  return chainEvent(head, event);
}

/** Re-links a batch, in order, onto `head`. */
export function rechainAll(head: string, events: readonly SentinelEvent[]): SentinelEvent[] {
  const out: SentinelEvent[] = [];
  let prev = head;
  for (const e of events) {
    const c = rechain(prev, e);
    out.push(c);
    prev = c.hash;
  }
  return out;
}

/** Keeps the newest `max` entries of a ring. */
export function trimRing<T>(list: readonly T[], max: number): T[] {
  return list.length > max ? list.slice(list.length - max) : [...list];
}

/**
 * Appends a batch to the shared chain: chain onto the head this instance last saw; if another
 * instance appended first, re-chain onto the head the store reports and try again (at most
 * MAX_RETRIES times). Returns the new head, or null when it gave up (caller logs and drops).
 */
export async function appendShared(
  backend: SharedLogBackend,
  knownHead: string,
  events: readonly SentinelEvent[],
  maxLen: number = LIMIARES.maxEventos,
): Promise<string | null> {
  if (events.length === 0) return knownHead;
  let head = knownHead;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const batch = rechainAll(head, events);
    const r = await backend.appendIfHead(head, batch, maxLen);
    if (r.ok) return batch[batch.length - 1]!.hash;
    head = r.head;
  }
  return null;
}

/**
 * Pure merge of one reported incident into the shared list. An open incident (same key, last
 * seen within `incidenteAbertoMs` of this report) keeps its id (the first writer wins) and gets
 * `delta` more events and the later `ultimoVisto`; otherwise the report becomes a new incident.
 * The list keeps the newest `maxIncidentes`.
 */
export function mergeIncident(
  registros: readonly RegistroIncidente[],
  reported: Incidente,
  delta: number,
): { registros: RegistroIncidente[]; incidente: Incidente; novo: boolean } {
  const chave = incidentKey(reported);
  const t = Date.parse(reported.ultimoVisto);
  for (let i = registros.length - 1; i >= 0; i--) {
    const r = registros[i]!;
    if (r.chave !== chave || Math.abs(t - Date.parse(r.inc.ultimoVisto)) > LIMIARES.incidenteAbertoMs) continue;
    const inc: Incidente = {
      ...r.inc,
      contagem: r.inc.contagem + Math.max(0, delta),
      ultimoVisto: reported.ultimoVisto > r.inc.ultimoVisto ? reported.ultimoVisto : r.inc.ultimoVisto,
      primeiroVisto: reported.primeiroVisto < r.inc.primeiroVisto ? reported.primeiroVisto : r.inc.primeiroVisto,
    };
    const next = [...registros];
    next[i] = { chave, inc };
    return { registros: next, incidente: inc, novo: false };
  }
  const inc: Incidente = { ...reported, contagem: Math.max(1, delta) };
  return { registros: trimRing([...registros, { chave, inc }], LIMIARES.maxIncidentes), incidente: inc, novo: true };
}

/**
 * Upserts one incident with compare-and-set, retried at most MAX_RETRIES times on a concurrent
 * write. Returns the shared incident and whether this call created it, or null when it gave up.
 */
export async function upsertShared(
  backend: SharedLogBackend,
  reported: Incidente,
  delta: number,
): Promise<{ incidente: Incidente; novo: boolean } | null> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const { version, registros } = await backend.readIncidents();
    const m = mergeIncident(registros, reported, delta);
    if (await backend.writeIncidentsIf(version, m.registros)) return { incidente: m.incidente, novo: m.novo };
  }
  return null;
}

/**
 * Per instance: how many events of each local incident were already reported to the shared
 * store, so each report adds only what is new (A and B both counting the same attack sum up
 * instead of overwriting each other). Bounded.
 */
export class DeltaTracker {
  private readonly reported = new Map<string, number>();

  constructor(private readonly maxIds = LIMIARES.maxIncidentes * 4) {}

  /** Events of `inc` not yet reported. */
  pending(inc: Incidente): number {
    return Math.max(0, inc.contagem - (this.reported.get(inc.id) ?? 0));
  }

  /** Marks `inc` as reported up to its current count (call only after a successful upsert). */
  commit(inc: Incidente): void {
    this.reported.delete(inc.id);
    if (this.reported.size >= this.maxIds) {
      const oldest = this.reported.keys().next().value;
      if (oldest !== undefined) this.reported.delete(oldest);
    }
    this.reported.set(inc.id, inc.contagem);
  }
}

/** What one batch of local occurrences sends to the shared store: real (non-simulated) events in order, and the latest state of each touched incident (AUD-005). */
export function mirrorPayload(ocorrencias: readonly Ocorrencia[]): { eventos: SentinelEvent[]; incidentes: Incidente[] } {
  const eventos = ocorrencias.flatMap((o) => (o.evento && !o.evento.simulado ? [o.evento] : []));
  const byId = new Map<string, Incidente>();
  for (const o of ocorrencias) if (o.incidente && !o.incidente.simulado) byId.set(o.incidente.id, o.incidente);
  return { eventos, incidentes: [...byId.values()] };
}

/** Per local incident id: the shared incident it was merged into, and whether that upsert created it. */
export type MirrorResult = Map<string, { incidente: Incidente; novo: boolean }>;

/**
 * Which incidents of one batch page the team (one alert per id at most): only when this
 * instance's detector opened it (`novoIncidente` on any occurrence of that id) AND, if the shared
 * upsert answered for it, that upsert created the shared incident. A shared write that failed
 * (no result for the id) falls back to the local decision. Simulated incidents never alert.
 */
export function incidentesParaAlertar(ocorrencias: readonly Ocorrencia[], shared: MirrorResult | null): Incidente[] {
  const local = new Map<string, { inc: Incidente; novo: boolean }>();
  for (const o of ocorrencias) {
    if (!o.incidente) continue;
    const prev = local.get(o.incidente.id);
    local.set(o.incidente.id, { inc: o.incidente, novo: o.novoIncidente || (prev?.novo ?? false) });
  }
  const out: Incidente[] = [];
  for (const [id, { inc, novo }] of local) {
    if (inc.simulado || !novo) continue;
    const s = shared?.get(id);
    if (!s) out.push(inc);
    else if (s.novo) out.push(s.incidente);
  }
  return out;
}

/** The shared state as a snapshot (same shape as the in-memory one), with the full chain check. */
export function sharedSnapshot(s: SharedState, maxLen: number = LIMIARES.maxEventos): SentinelSnapshot {
  return {
    eventos: s.eventos.map((e) => ({ ...e })),
    incidentes: s.incidentes.map((r) => ({ ...r.inc })).reverse(),
    cadeiaValida: verifyChainState(s.eventos, { lastHash: s.head, total: s.total, maxLen }),
    ultimoHash: s.head,
    total: s.total,
  };
}
