import { chainEvent, GENESIS_HASH, verifyChainState } from './chain';
import { DESCRICAO, LIMIARES, SEVERIDADE, type Incidente, type SentinelEvent, type TipoEvento } from './events';
import { safeDetalhe } from './mask';

/**
 * PegaFraude Sentinel detector: pure, in-memory, clock injected on every call.
 * It turns observations (rate-limit hits, verdicts, session-code checks, registry failures) into
 * hash-chained, masked events, and events into deduplicated incidents. It never sees a raw IP:
 * callers pass an HMAC (`ipHash`). Input samples used for the probing check live only in memory,
 * for at most 2 minutes, and never enter an event.
 */

export interface EventoEntrada {
  tipo: TipoEvento;
  rota: string;
  ipHash: string;
  detalhe: string;
  simulado?: boolean;
}

export interface Ocorrencia {
  /** null when an identical event was logged less than a minute ago (suppressed). */
  evento: SentinelEvent | null;
  incidente: Incidente | null;
  /** true only when this occurrence opened a new incident: the one moment to send an alert. */
  novoIncidente: boolean;
}

export interface SentinelSnapshot {
  eventos: SentinelEvent[];
  incidentes: Incidente[];
  cadeiaValida: boolean;
  ultimoHash: string;
  total: number;
}

/** Levenshtein distance with an early exit: returns max + 1 as soon as it is clearly larger. */
export function editDistanceAtMost(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Normalized, bounded form of an input used only for the in-memory near-duplicate check. */
export function probeSample(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, LIMIARES.sondagem.amostraChars);
}

/** key → timestamps (or samples) inside a sliding window, with a bounded number of keys. */
class SlidingLog<T> {
  private readonly map = new Map<string, { t: number; v: T }[]>();

  constructor(private readonly maxKeys: number) {}

  /** Drops entries older than windowMs, appends one, and returns the window's entries. */
  add(key: string, t: number, v: T, windowMs: number, maxPerKey = Infinity): { t: number; v: T }[] {
    const fresh = this.window(key, t, windowMs);
    fresh.push({ t, v });
    while (fresh.length > maxPerKey) fresh.shift();
    this.put(key, fresh);
    return fresh;
  }

  /** The key's entries still inside the window (read only). */
  window(key: string, t: number, windowMs: number): { t: number; v: T }[] {
    return (this.map.get(key) ?? []).filter((x) => t - x.t < windowMs);
  }

  /** Delete before set, so Map order is least-recently-updated first and eviction drops the stalest key. */
  private put(key: string, list: { t: number; v: T }[]): void {
    this.map.delete(key);
    if (this.map.size >= this.maxKeys) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, list);
  }
}

interface IncidentRecord {
  chave: string;
  inc: Incidente;
}

export class Sentinel {
  private eventos: SentinelEvent[] = [];
  private lastHash = GENESIS_HASH;
  private total = 0;
  private incidentes: IncidentRecord[] = [];
  private readonly suppressed = new Map<string, number>();
  private readonly naoReconhecido = new SlidingLog<null>(LIMIARES.maxChaves);
  private readonly codigoFalho = new SlidingLog<null>(LIMIARES.maxChaves);
  private readonly medios = new SlidingLog<null>(LIMIARES.maxChaves);
  private readonly amostras = new SlidingLog<string>(LIMIARES.maxChaves);
  private readonly falhasLimiter = new SlidingLog<null>(1);

  /** Logs one event (unless an identical one was logged < 1 min ago) and applies the incident rules. */
  emit(input: EventoEntrada, now: Date): Ocorrencia {
    const t = now.getTime();
    const sim = input.simulado === true;
    const supKey = `${input.tipo}|${input.rota}|${input.ipHash}|${sim}`;
    const last = this.suppressed.get(supKey);
    if (last !== undefined && t - last < LIMIARES.supressaoMs) {
      // Same pattern again: no new log line and no count++ (contagem = events logged), but the
      // open incident stays open: its last-seen time moves.
      const sevS = SEVERIDADE[input.tipo];
      const key = sevS === 'alta' ? this.highKey(input.tipo, input.ipHash, sim) : sevS === 'media' ? `acumulo_medio|${input.ipHash}|${sim}` : null;
      const rec = key ? this.openIncident(key, t) : undefined;
      if (rec) rec.inc.ultimoVisto = now.toISOString();
      return { evento: null, incidente: rec ? { ...rec.inc } : null, novoIncidente: false };
    }
    if (this.suppressed.size >= LIMIARES.maxChaves) {
      for (const [k, v] of this.suppressed) if (t - v >= LIMIARES.supressaoMs) this.suppressed.delete(k);
      if (this.suppressed.size >= LIMIARES.maxChaves) this.suppressed.clear();
    }
    this.suppressed.delete(supKey);
    this.suppressed.set(supKey, t);

    const evento = chainEvent(this.lastHash, {
      ts: now.toISOString(),
      tipo: input.tipo,
      rota: input.rota,
      ipHash: input.ipHash,
      detalhe: safeDetalhe(input.detalhe),
      ...(sim ? { simulado: true as const } : {}),
    });
    this.lastHash = evento.hash;
    this.total++;
    this.eventos.push(evento);
    if (this.eventos.length > LIMIARES.maxEventos) this.eventos.splice(0, this.eventos.length - LIMIARES.maxEventos);

    const sev = SEVERIDADE[input.tipo];
    if (sev === 'alta') {
      const { rec, novo } = this.openOrBump(this.highKey(input.tipo, input.ipHash, sim), input.tipo, 'alta', input.ipHash, sim, now);
      return { evento, incidente: { ...rec.inc }, novoIncidente: novo };
    }
    if (sev === 'media') {
      const n = this.medios.add(`${input.ipHash}|${sim}`, t, null, LIMIARES.acumulo.janelaMs).length;
      const key = `acumulo_medio|${input.ipHash}|${sim}`;
      if (n >= LIMIARES.acumulo.min) {
        const { rec, novo } = this.openOrBump(key, 'acumulo_medio', 'media', input.ipHash, sim, now);
        return { evento, incidente: { ...rec.inc }, novoIncidente: novo };
      }
      const rec = this.openIncident(key, t);
      if (rec) {
        this.touch(rec.inc, now);
        return { evento, incidente: { ...rec.inc }, novoIncidente: false };
      }
    }
    return { evento, incidente: null, novoIncidente: false };
  }

  /** A request was refused by the rate limiter. */
  limitExceeded(ipHash: string, rota: string, escopo: 'ip' | 'global', limite: number, now: Date, simulado = false): Ocorrencia {
    const quem = escopo === 'ip' ? 'por IP' : 'global da rota';
    return this.emit({ tipo: 'limite_excedido', rota, ipHash, detalhe: `limite ${quem} de ${limite}/min excedido`, simulado }, now);
  }

  /** The rate-limit store failed; the request was let through (fail-open for availability). */
  limiterDown(ipHash: string, rota: string, motivo: string, now: Date): Ocorrencia {
    const { limiterFalhas } = LIMIARES;
    const n = this.falhasLimiter.add('store', now.getTime(), null, limiterFalhas.janelaMs, limiterFalhas.min * 10).length;
    const o = this.emit({ tipo: 'limiter_indisponivel', rota, ipHash, detalhe: `limitador indisponível, contadores locais em uso: ${motivo}` }, now);
    if (n < limiterFalhas.min) return o;
    // The store itself is one global problem: one media incident, whoever hit it.
    const { rec, novo } = this.openOrBump('limiter_indisponivel|*|false', 'limiter_indisponivel', 'media', ipHash, false, now, !!o.evento);
    return { evento: o.evento, incidente: { ...rec.inc }, novoIncidente: novo };
  }

  /** The signed registry failed verification (signature or validity) while serving a request. */
  registryUntrusted(ipHash: string, rota: string, motivo: string, now: Date, simulado = false): Ocorrencia {
    return this.emit({ tipo: 'registro_nao_confiavel', rota, ipHash, detalhe: `registro oficial não confiável: ${motivo}`, simulado }, now);
  }

  /**
   * One verification answered. `naoReconhecido`: the response had at least one NAO_RECONHECIDO
   * item. `sample`: the input, used only in memory for the near-duplicate (probing) check.
   */
  observeVerification(
    ipHash: string,
    rota: string,
    obs: { naoReconhecido: boolean; sample: string },
    now: Date,
    simulado = false,
  ): Ocorrencia[] {
    const t = now.getTime();
    const out: Ocorrencia[] = [];
    const src = `${ipHash}|${simulado}`;
    if (obs.naoReconhecido) {
      const n = this.naoReconhecido.add(src, t, null, LIMIARES.rajada.janelaMs).length;
      if (n >= LIMIARES.rajada.min) {
        out.push(
          this.emit({ tipo: 'rajada_nao_reconhecido', rota, ipHash, detalhe: `${n} respostas NÃO RECONHECIDO em 1 min`, simulado }, now),
        );
      }
    }
    const s = probeSample(obs.sample);
    if (s) {
      const { sondagem } = LIMIARES;
      const recent = this.amostras.window(src, t, sondagem.janelaMs);
      const retry = recent.some((x) => x.v === s && t - x.t < sondagem.repeticaoIgnoradaMs);
      const window = retry ? recent : this.amostras.add(src, t, s, sondagem.janelaMs, sondagem.min * 3);
      const similar = new Set(
        window.filter((x) => editDistanceAtMost(x.v, s, sondagem.distanciaMax) <= sondagem.distanciaMax).map((x) => x.v),
      ).size;
      if (!retry && similar >= sondagem.min) {
        out.push(
          this.emit({ tipo: 'sondagem_limiar', rota, ipHash, detalhe: `${similar} entradas quase idênticas em 2 min`, simulado }, now),
        );
      }
    }
    return out;
  }

  /** Session codes checked in one request: `falhas` of them were not accepted. */
  observeCodeChecks(ipHash: string, rota: string, falhas: number, now: Date, simulado = false): Ocorrencia[] {
    const t = now.getTime();
    const out: Ocorrencia[] = [];
    const { forcaBruta } = LIMIARES;
    const k = Math.max(0, Math.min(Math.floor(falhas), forcaBruta.maxPorRequisicao));
    for (let i = 0; i < k; i++) {
      const n = this.codigoFalho.add(`${ipHash}|${simulado}`, t, null, forcaBruta.janelaMs, forcaBruta.maxPorChave).length;
      if (n >= LIMIARES.forcaBruta.min) {
        out.push(
          this.emit({ tipo: 'forca_bruta_codigo', rota, ipHash, detalhe: `${n} códigos de sessão inválidos em 5 min`, simulado }, now),
        );
      }
    }
    return out;
  }

  snapshot(limit = LIMIARES.maxEventos): SentinelSnapshot {
    const eventos = this.eventos.slice(-limit).map((e) => ({ ...e }));
    return {
      eventos,
      incidentes: this.incidentes.map((r) => ({ ...r.inc })).reverse(),
      cadeiaValida: verifyChainState(this.eventos, { lastHash: this.lastHash, total: this.total, maxLen: LIMIARES.maxEventos }),
      ultimoHash: this.lastHash,
      total: this.total,
    };
  }

  /** 6 lowercase base-36 chars: ids from different server instances do not collide in practice. */
  private randomId(): string {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
  }

  private highKey(tipo: TipoEvento, ipHash: string, sim: boolean): string {
    // A bad registry is one global problem, whoever happened to trigger it.
    return `${tipo}|${tipo === 'registro_nao_confiavel' ? '*' : ipHash}|${sim}`;
  }

  private openIncident(chave: string, t: number): IncidentRecord | undefined {
    for (let i = this.incidentes.length - 1; i >= 0; i--) {
      const r = this.incidentes[i]!;
      if (r.chave === chave && t - Date.parse(r.inc.ultimoVisto) <= LIMIARES.incidenteAbertoMs) return r;
    }
    return undefined;
  }

  private touch(inc: Incidente, now: Date): void {
    inc.contagem++;
    inc.ultimoVisto = now.toISOString();
  }

  private openOrBump(
    chave: string,
    regra: Incidente['regra'],
    severidade: Incidente['severidade'],
    ipHash: string,
    sim: boolean,
    now: Date,
    countIt = true,
  ): { rec: IncidentRecord; novo: boolean } {
    const open = this.openIncident(chave, now.getTime());
    if (open) {
      if (countIt) this.touch(open.inc, now);
      else open.inc.ultimoVisto = now.toISOString();
      return { rec: open, novo: false };
    }
    const ts = now.toISOString();
    const inc: Incidente = {
      id: `INC-${ts.slice(0, 10).replace(/-/g, '')}-${this.randomId()}${sim ? '-SIM' : ''}`,
      regra,
      titulo: DESCRICAO[regra],
      severidade,
      ipHash,
      primeiroVisto: ts,
      ultimoVisto: ts,
      contagem: 1,
      runbook: '/incidente',
      ...(sim ? { simulado: true as const } : {}),
    };
    const rec = { chave, inc };
    this.incidentes.push(rec);
    if (this.incidentes.length > LIMIARES.maxIncidentes) this.incidentes.shift();
    return { rec, novo: true };
  }
}
