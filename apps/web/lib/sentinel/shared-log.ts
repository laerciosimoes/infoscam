import {
  appendShared,
  DeltaTracker,
  GENESIS_HASH,
  LIMIARES,
  mirrorPayload,
  sharedSnapshot,
  upsertShared,
  type AppendResult,
  type MirrorResult,
  type Ocorrencia,
  type RegistroIncidente,
  type SentinelEvent,
  type SentinelSnapshot,
  type SharedLogBackend,
  type SharedState,
} from '@pegafraude/core';
import type { Redis } from '@upstash/redis';
import { getRedis } from './store';

/**
 * Shared Sentinel log on Upstash Redis. Detection stays per instance; only the resulting (already
 * masked) events and incidents are mirrored here, so every instance shows the same log. Without
 * Upstash nothing is mirrored and the panel shows the in-memory view. Verdicts never depend on it.
 *
 * Redis only runs the atomic parts (Lua): compare-and-append of a pre-chained batch, and a
 * compare-and-set of the incident list. Chaining, retries and the incident merge are in
 * @pegafraude/core (sentinel/shared.ts), tested with a fake store.
 */

export const SHARED_TIMEOUT_MS = 1000;

// One hash tag so the keys of each script share a slot.
const K = {
  eventos: '{pf:sentinel}:v1:eventos',
  meta: '{pf:sentinel}:v1:meta',
  incidentes: '{pf:sentinel}:v1:incidentes',
  versao: '{pf:sentinel}:v1:incidentes:versao',
};

// Every value comes back with a short prefix so the client never auto-parses it into something else.
const APPEND_LUA = `
local head = redis.call('HGET', KEYS[2], 'head')
if not head then head = ARGV[3] end
if head ~= ARGV[1] then return {0, 'h:' .. head} end
for i = 5, #ARGV do redis.call('RPUSH', KEYS[1], ARGV[i]) end
redis.call('LTRIM', KEYS[1], -tonumber(ARGV[2]), -1)
redis.call('HSET', KEYS[2], 'head', ARGV[4])
redis.call('HINCRBY', KEYS[2], 'total', #ARGV - 4)
return {1, 'h:' .. ARGV[4]}
`;

const READ_INCIDENTS_LUA = `
local v = redis.call('GET', KEYS[2]) or '0'
local d = redis.call('GET', KEYS[1]) or '[]'
return {'v:' .. v, 'd:' .. d}
`;

const CAS_INCIDENTS_LUA = `
local v = redis.call('GET', KEYS[2]) or '0'
if v ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
return 1
`;

const READ_ALL_LUA = `
local ev = redis.call('LRANGE', KEYS[1], 0, -1)
local head = redis.call('HGET', KEYS[2], 'head') or ARGV[1]
local total = redis.call('HGET', KEYS[2], 'total') or '0'
local inc = redis.call('GET', KEYS[3]) or '[]'
local out = {'h:' .. head, 't:' .. total, 'i:' .. inc}
for i = 1, #ev do out[#out + 1] = 'e:' .. ev[i] end
return out
`;

function unprefix(x: unknown, p: string): string {
  const s = typeof x === 'string' ? x : String(x);
  if (!s.startsWith(p)) throw new Error(`shared log: unexpected reply (${p})`);
  return s.slice(p.length);
}

function parseRegistros(json: string): RegistroIncidente[] {
  const v: unknown = JSON.parse(json);
  if (!Array.isArray(v)) return [];
  return v.filter(
    (r): r is RegistroIncidente =>
      !!r && typeof r === 'object' && typeof (r as RegistroIncidente).chave === 'string' && typeof (r as RegistroIncidente).inc?.id === 'string',
  );
}

/** A stored line that is not valid JSON stays in the list as a broken entry, so the chain check fails instead of hiding it. */
function parseEvento(json: string): SentinelEvent {
  try {
    const e = JSON.parse(json) as SentinelEvent;
    if (e && typeof e === 'object' && typeof e.hash === 'string') return e;
  } catch {
    // fall through
  }
  return { ts: '', tipo: 'limite_excedido', rota: '', ipHash: '', detalhe: '(entrada ilegível no log compartilhado)', prevHash: '', hash: '' };
}

class UpstashSharedLog implements SharedLogBackend {
  constructor(private readonly redis: Redis) {}

  async appendIfHead(expectedPrev: string, events: SentinelEvent[], maxLen: number): Promise<AppendResult> {
    const last = events[events.length - 1]!.hash;
    const r = (await this.redis.eval(APPEND_LUA, [K.eventos, K.meta], [expectedPrev, String(maxLen), GENESIS_HASH, last, ...events.map((e) => JSON.stringify(e))])) as unknown[];
    const head = unprefix(r[1], 'h:');
    return Number(r[0]) === 1 ? { ok: true } : { ok: false, head };
  }

  async readIncidents(): Promise<{ version: string; registros: RegistroIncidente[] }> {
    const r = (await this.redis.eval(READ_INCIDENTS_LUA, [K.incidentes, K.versao], [])) as unknown[];
    return { version: unprefix(r[0], 'v:'), registros: parseRegistros(unprefix(r[1], 'd:')) };
  }

  async writeIncidentsIf(version: string, registros: RegistroIncidente[]): Promise<boolean> {
    const r = await this.redis.eval(CAS_INCIDENTS_LUA, [K.incidentes, K.versao], [version, JSON.stringify(registros)]);
    return Number(r) === 1;
  }

  async read(): Promise<SharedState> {
    const r = (await this.redis.eval(READ_ALL_LUA, [K.eventos, K.meta, K.incidentes], [GENESIS_HASH])) as unknown[];
    const total = Number(unprefix(r[1], 't:'));
    return {
      head: unprefix(r[0], 'h:'),
      total: Number.isFinite(total) ? total : -1,
      incidentes: parseRegistros(unprefix(r[2], 'i:')),
      eventos: r.slice(3).map((x) => parseEvento(unprefix(x, 'e:'))),
    };
  }
}

const g = globalThis as typeof globalThis & {
  __pegafraudeShared?: {
    backend: SharedLogBackend;
    knownHead: string;
    tracker: DeltaTracker;
    /** Tail of this instance's mirror queue: writes run one at a time (tracker and knownHead are not safe to interleave). */
    queue: Promise<unknown>;
  } | null;
};

function state() {
  if (g.__pegafraudeShared !== undefined) return g.__pegafraudeShared;
  const r = getRedis();
  g.__pegafraudeShared = r ? { backend: new UpstashSharedLog(r), knownHead: GENESIS_HASH, tracker: new DeltaTracker(), queue: Promise.resolve() } : null;
  return g.__pegafraudeShared;
}

/** true when events and incidents are mirrored to Upstash. */
export function sharedLogEnabled(): boolean {
  return state() !== null;
}

class SharedTimeoutError extends Error {
  constructor() {
    super(`shared log timeout (${SHARED_TIMEOUT_MS} ms)`);
    this.name = 'SharedTimeoutError';
  }
}

async function withTimeout<T>(fn: () => Promise<T>, ms = SHARED_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SharedTimeoutError()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export type { MirrorResult };

/**
 * Mirrors one batch of occurrences: events (compare-and-append, re-chained on conflict) and the
 * latest state of each touched incident (upsert). Returns null when the shared log is off or the
 * write failed or timed out (callers then fall back to the local alert decision). Never throws.
 */
export async function mirror(ocorrencias: readonly Ocorrencia[]): Promise<MirrorResult | null> {
  const st = state();
  if (!st) return null;
  const { eventos, incidentes } = mirrorPayload(ocorrencias);
  if (eventos.length === 0 && incidentes.length === 0) return new Map();
  // Serialized per instance: each write waits for the previous one to finish (a failure never
  // breaks the chain). Each queued write is itself capped at 1 s so a hung call cannot stall the
  // queue; the caller's wait (queue included) is capped at 1 s too. A write that times out may
  // still land later.
  const work = st.queue.catch(() => undefined).then(() => withTimeout(() => mirrorNow(st, eventos, incidentes)));
  st.queue = work.catch(() => undefined);
  try {
    return await withTimeout(() => work);
  } catch (err) {
    console.error('[sentinel] shared log write failed (ignored)', err instanceof Error ? err.message : err);
    return null;
  }
}

async function mirrorNow(
  st: NonNullable<ReturnType<typeof state>>,
  eventos: SentinelEvent[],
  incidentes: ReturnType<typeof mirrorPayload>['incidentes'],
): Promise<MirrorResult> {
  if (eventos.length > 0) {
    const head = await appendShared(st.backend, st.knownHead, eventos, LIMIARES.maxEventos);
    if (head) st.knownHead = head;
    else console.error(`[sentinel] shared log: ${eventos.length} evento(s) descartado(s) após tentativas concorrentes`);
  }
  const out: MirrorResult = new Map();
  for (const inc of incidentes) {
    const r = await upsertShared(st.backend, inc, st.tracker.pending(inc));
    if (r) {
      st.tracker.commit(inc);
      out.set(inc.id, r);
    } else {
      console.error(`[sentinel] shared log: incidente ${inc.id} não gravado após tentativas concorrentes`);
    }
  }
  return out;
}

/** The shared log as a snapshot (full chain check). Throws when Upstash is off, slow or failing. */
export async function readShared(): Promise<SentinelSnapshot> {
  const st = state();
  if (!st) throw new Error('shared log not configured');
  const s = await withTimeout(() => st.backend.read());
  return sharedSnapshot(s, LIMIARES.maxEventos);
}
