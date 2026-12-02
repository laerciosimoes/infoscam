import { describe, expect, it } from 'vitest';
import {
  appendShared,
  chainEvent,
  DeltaTracker,
  GENESIS_HASH,
  incidentKey,
  incidentesParaAlertar,
  LIMIARES,
  MAX_RETRIES,
  mergeIncident,
  mirrorPayload,
  rechain,
  rechainAll,
  Sentinel,
  sharedSnapshot,
  trimRing,
  upsertShared,
  CENARIOS,
  type AppendResult,
  type Incidente,
  type MirrorResult,
  type Ocorrencia,
  type RegistroIncidente,
  type SentinelEvent,
  type SharedLogBackend,
  type SharedState,
} from '../src/index';

const T0 = new Date('2026-12-01T12:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const IP = 'a1b2c3d4e5f60718';
const MIN = 60_000;

/** In-memory stand-in for the Redis scripts: same compare-and-append / compare-and-set semantics. */
class FakeBackend implements SharedLogBackend {
  eventos: SentinelEvent[] = [];
  head = GENESIS_HASH;
  total = 0;
  registros: RegistroIncidente[] = [];
  version = 0;
  appendCalls = 0;
  /** Runs once before the next append is applied (to inject a concurrent writer). */
  beforeAppend: (() => Promise<void>) | null = null;
  beforeWrite: (() => Promise<void>) | null = null;

  async appendIfHead(expectedPrev: string, events: SentinelEvent[], maxLen: number): Promise<AppendResult> {
    this.appendCalls++;
    const hook = this.beforeAppend;
    this.beforeAppend = null;
    if (hook) await hook();
    if (this.head !== expectedPrev) return { ok: false, head: this.head };
    this.eventos = trimRing([...this.eventos, ...events.map((e) => ({ ...e }))], maxLen);
    this.head = events[events.length - 1]!.hash;
    this.total += events.length;
    return { ok: true };
  }

  async readIncidents() {
    return { version: String(this.version), registros: this.registros.map((r) => ({ chave: r.chave, inc: { ...r.inc } })) };
  }

  async writeIncidentsIf(version: string, registros: RegistroIncidente[]) {
    const hook = this.beforeWrite;
    this.beforeWrite = null;
    if (hook) await hook();
    if (String(this.version) !== version) return false;
    this.registros = registros;
    this.version++;
    return true;
  }

  async read(): Promise<SharedState> {
    return { eventos: this.eventos.map((e) => ({ ...e })), head: this.head, total: this.total, incidentes: this.registros };
  }
}

function ev(i: number, extra: Partial<SentinelEvent> = {}): SentinelEvent {
  return chainEvent('f'.repeat(64), {
    ts: at(i * 1000).toISOString(),
    tipo: 'limite_excedido',
    rota: '/api/verificar',
    ipHash: IP,
    detalhe: `evento ${i}`,
    ...extra,
  });
}

function inc(over: Partial<Incidente> = {}): Incidente {
  return {
    id: 'INC-20261201-aaaaaa',
    regra: 'forca_bruta_codigo',
    titulo: 'força bruta em códigos de sessão',
    severidade: 'alta',
    ipHash: IP,
    primeiroVisto: T0.toISOString(),
    ultimoVisto: T0.toISOString(),
    contagem: 1,
    runbook: '/incidente',
    ...over,
  };
}

describe('shared log: chaining (pure)', () => {
  it('rechain keeps the body and links onto the new head', () => {
    const e = ev(1);
    const r = rechain(GENESIS_HASH, e);
    expect(r.prevHash).toBe(GENESIS_HASH);
    expect(r.detalhe).toBe(e.detalhe);
    expect(r.hash).toBe(chainEvent(GENESIS_HASH, e).hash);
    const all = rechainAll(GENESIS_HASH, [ev(1), ev(2), ev(3)]);
    expect(all[1]!.prevHash).toBe(all[0]!.hash);
    expect(all[2]!.prevHash).toBe(all[1]!.hash);
  });

  it('trims the ring to the newest entries', () => {
    expect(trimRing([1, 2, 3, 4], 2)).toEqual([3, 4]);
    expect(trimRing([1], 2)).toEqual([1]);
  });

  it('ring trim at 500 keeps the shared chain valid', async () => {
    const b = new FakeBackend();
    let head = GENESIS_HASH;
    for (let i = 0; i < LIMIARES.maxEventos + 20; i += 10) {
      head = (await appendShared(b, head, Array.from({ length: 10 }, (_, j) => ev(i + j))))!;
    }
    expect(b.eventos).toHaveLength(LIMIARES.maxEventos);
    expect(b.total).toBe(LIMIARES.maxEventos + 20);
    expect(sharedSnapshot(await b.read()).cadeiaValida).toBe(true);
  });
});

describe('shared log: matrix rows', () => {
  it('cross-instance view: an event logged by A is read by B with a valid chain', async () => {
    const b = new FakeBackend();
    const a = new Sentinel();
    const o = a.limitExceeded(IP, '/api/verificar', 'ip', 20, T0);
    const { eventos } = mirrorPayload([o]);
    expect(await appendShared(b, GENESIS_HASH, eventos)).not.toBeNull();
    // "Instance B" only reads the shared store.
    const snap = sharedSnapshot(await b.read());
    expect(snap.eventos).toHaveLength(1);
    expect(snap.eventos[0]!.detalhe).toBe(o.evento!.detalhe);
    expect(snap.cadeiaValida).toBe(true);
    expect(snap.ultimoHash).toBe(snap.eventos[0]!.hash);
  });

  it('concurrent appends with the same head: both stored, one valid chain', async () => {
    const b = new FakeBackend();
    // A and B both believe the head is GENESIS. B lands first, while A is in flight.
    b.beforeAppend = async () => {
      expect(await appendShared(b, GENESIS_HASH, [ev(100)])).not.toBeNull();
    };
    const headA = await appendShared(b, GENESIS_HASH, [ev(1), ev(2)]);
    expect(headA).toBe(b.head);
    expect(b.eventos.map((e) => e.detalhe)).toEqual(['evento 100', 'evento 1', 'evento 2']);
    expect(sharedSnapshot(await b.read()).cadeiaValida).toBe(true);
  });

  it('gives up after MAX_RETRIES re-chains (caller logs and drops)', async () => {
    const b = new FakeBackend();
    b.appendIfHead = async () => {
      b.appendCalls++;
      return { ok: false, head: 'e'.repeat(64) };
    };
    expect(await appendShared(b, GENESIS_HASH, [ev(1)])).toBeNull();
    expect(b.appendCalls).toBe(MAX_RETRIES + 1);
  });

  it('duplicate incident: A and B open forca_bruta_codigo for the same ipHash: one incident, first id, summed count, one "novo"', async () => {
    const b = new FakeBackend();
    const a = new Sentinel();
    const c = new Sentinel();
    const fail5 = (s: Sentinel, t: Date) => [...s.observeCodeChecks(IP, '/api/verificar', 3, t), ...s.observeCodeChecks(IP, '/api/verificar', 2, t)];
    const incA = mirrorPayload(fail5(a, T0)).incidentes[0]!;
    const incB = mirrorPayload(fail5(c, at(2 * MIN))).incidentes[0]!;
    expect(incA.id).not.toBe(incB.id);

    const ra = await upsertShared(b, incA, incA.contagem);
    const rb = await upsertShared(b, incB, incB.contagem);
    expect(ra!.novo).toBe(true);
    expect(rb!.novo).toBe(false);
    expect(b.registros).toHaveLength(1);
    expect(b.registros[0]!.inc.id).toBe(incA.id);
    expect(b.registros[0]!.inc.contagem).toBe(incA.contagem + incB.contagem);
    expect(b.registros[0]!.inc.ultimoVisto).toBe(incB.ultimoVisto);
    // Exactly one report says "new": the one webhook.
    expect([ra, rb].filter((r) => r!.novo)).toHaveLength(1);
  });

  it('concurrent incident upsert: the loser retries and merges instead of overwriting', async () => {
    const b = new FakeBackend();
    b.beforeWrite = async () => {
      await upsertShared(b, inc({ id: 'INC-20261201-bbbbbb' }), 1);
    };
    const r = await upsertShared(b, inc(), 1);
    expect(r!.novo).toBe(false);
    expect(b.registros).toHaveLength(1);
    expect(b.registros[0]!.inc.id).toBe('INC-20261201-bbbbbb');
    expect(b.registros[0]!.inc.contagem).toBe(2);
  });

  it('tampered shared entry: editing one stored event breaks the chain', async () => {
    const b = new FakeBackend();
    await appendShared(b, GENESIS_HASH, [ev(1), ev(2), ev(3)]);
    expect(sharedSnapshot(await b.read()).cadeiaValida).toBe(true);
    b.eventos[1] = { ...b.eventos[1]!, detalhe: 'editado' };
    expect(sharedSnapshot(await b.read()).cadeiaValida).toBe(false);
    // Deleting the newest is caught by the stored head/total too.
    const c = new FakeBackend();
    await appendShared(c, GENESIS_HASH, [ev(1), ev(2)]);
    c.eventos.pop();
    expect(sharedSnapshot(await c.read()).cadeiaValida).toBe(false);
  });
});

describe('shared log: incident merge (pure)', () => {
  it('dedupe key: rule + ipHash (or * for global rules) + simulado', () => {
    expect(incidentKey(inc())).toBe(`forca_bruta_codigo|${IP}|false`);
    expect(incidentKey(inc({ simulado: true }))).toBe(`forca_bruta_codigo|${IP}|true`);
    expect(incidentKey(inc({ regra: 'registro_nao_confiavel' }))).toBe('registro_nao_confiavel|*|false');
    expect(incidentKey(inc({ regra: 'limiter_indisponivel', ipHash: 'x' }))).toBe('limiter_indisponivel|*|false');
  });

  it('after the 15-minute open window, the same pattern opens a new incident', () => {
    const first = mergeIncident([], inc(), 1);
    const later = mergeIncident(first.registros, inc({ id: 'INC-20261201-cccccc', ultimoVisto: at(LIMIARES.incidenteAbertoMs + 1).toISOString() }), 1);
    expect(later.novo).toBe(true);
    expect(later.registros).toHaveLength(2);
  });

  it('simulated and real incidents never merge', () => {
    const real = mergeIncident([], inc(), 1);
    const sim = mergeIncident(real.registros, inc({ id: 'INC-20261201-dddddd-SIM', simulado: true }), 1);
    expect(sim.novo).toBe(true);
  });

  it('keeps at most maxIncidentes, dropping the oldest', () => {
    let regs: RegistroIncidente[] = [];
    for (let i = 0; i < LIMIARES.maxIncidentes + 5; i++) {
      regs = mergeIncident(regs, inc({ id: `INC-${i}`, ipHash: `ip${i}` }), 1).registros;
    }
    expect(regs).toHaveLength(LIMIARES.maxIncidentes);
    expect(regs[0]!.inc.id).toBe('INC-5');
  });

  it('delta tracker reports only events not yet mirrored', () => {
    const t = new DeltaTracker();
    const i1 = inc({ contagem: 2 });
    expect(t.pending(i1)).toBe(2);
    t.commit(i1);
    expect(t.pending({ ...i1, contagem: 5 })).toBe(3);
    expect(t.pending(i1)).toBe(0);
  });

  it('mirror payload: excludes simulated events/incidents so simulations cannot evict real shared evidence (AUD-005)', async () => {
    const s = new Sentinel();
    const simOc = CENARIOS.forca_bruta(s, T0);
    const simPayload = mirrorPayload(simOc);
    expect(simPayload.eventos).toHaveLength(0);
    expect(simPayload.incidentes).toHaveLength(0);

    const realOc = [
      ...s.observeCodeChecks(IP, '/api/verificar', 3, T0, false),
      ...s.observeCodeChecks(IP, '/api/verificar', 2, T0, false),
    ];
    const p = mirrorPayload(realOc);
    expect(p.eventos.length).toBeGreaterThan(0);
    expect(p.incidentes).toHaveLength(1);
    expect(p.incidentes[0]!.simulado).toBeUndefined();
    const b = new FakeBackend();
    await appendShared(b, GENESIS_HASH, p.eventos);
    await upsertShared(b, p.incidentes[0]!, p.incidentes[0]!.contagem);
    const snap = sharedSnapshot(await b.read());
    expect(snap.incidentes[0]!.id).toBe(p.incidentes[0]!.id);
    expect(snap.cadeiaValida).toBe(true);
  });
});

describe('shared log: alert decision (pure)', () => {
  const oc = (i: Incidente, novoIncidente: boolean): Ocorrencia => ({ evento: null, incidente: i, novoIncidente });
  const ids = (xs: Incidente[]) => xs.map((x) => x.id);

  it('local new + shared created it: alerts once, with the shared incident', () => {
    const local = inc();
    const shared: MirrorResult = new Map([[local.id, { incidente: { ...local, contagem: 3 }, novo: true }]]);
    const out = incidentesParaAlertar([oc(local, true)], shared);
    expect(out).toHaveLength(1);
    expect(out[0]!.contagem).toBe(3);
  });

  it('local new + merged into an existing shared incident: no alert', () => {
    const local = inc();
    const shared: MirrorResult = new Map([[local.id, { incidente: inc({ id: 'INC-outro' }), novo: false }]]);
    expect(incidentesParaAlertar([oc(local, true)], shared)).toEqual([]);
  });

  it('shared write failed (null or no entry for the id): falls back to the local decision', () => {
    const local = inc();
    expect(ids(incidentesParaAlertar([oc(local, true)], null))).toEqual([local.id]);
    expect(ids(incidentesParaAlertar([oc(local, true)], new Map()))).toEqual([local.id]);
    expect(incidentesParaAlertar([oc(local, false)], null)).toEqual([]);
  });

  it('a later upsert that creates (or re-creates) the shared incident does not page again when the local one is old', () => {
    const local = inc({ contagem: 4 });
    const shared: MirrorResult = new Map([[local.id, { incidente: local, novo: true }]]);
    expect(incidentesParaAlertar([oc(local, false)], shared)).toEqual([]);
  });

  it('one alert per id, even when only a later occurrence carries novoIncidente', () => {
    const local = inc();
    const out = incidentesParaAlertar([oc(local, false), oc({ ...local, contagem: 2 }, true), oc({ ...local, contagem: 3 }, false)], null);
    expect(out).toHaveLength(1);
    expect(out[0]!.contagem).toBe(3);
  });

  it('simulated incidents never alert', () => {
    const sim = inc({ id: 'INC-x-SIM', simulado: true });
    expect(incidentesParaAlertar([oc(sim, true)], null)).toEqual([]);
    expect(incidentesParaAlertar([oc(sim, true)], new Map([[sim.id, { incidente: sim, novo: true }]]))).toEqual([]);
  });
});

describe('shared log: snapshot order', () => {
  it('lists incidents newest first', async () => {
    const b = new FakeBackend();
    await upsertShared(b, inc({ id: 'INC-antigo' }), 1);
    await upsertShared(b, inc({ id: 'INC-novo', regra: 'registro_nao_confiavel', ultimoVisto: at(MIN).toISOString() }), 1);
    const snap = sharedSnapshot(await b.read());
    expect(snap.incidentes.map((i) => i.id)).toEqual(['INC-novo', 'INC-antigo']);
  });
});
