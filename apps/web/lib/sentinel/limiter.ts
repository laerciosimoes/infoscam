import {
  applyLimits,
  JANELA_LIMITE_MS,
  LIMITES,
  MSG_LIMITE,
  incidentesParaAlertar,
  Sentinel,
  type MirrorResult,
  type Ocorrencia,
  type RotaLimitada,
} from '@pegafraude/core';
import { after } from 'next/server';
import { sendAlert } from './alert';
import { requestIpHash } from './ip';
import { mirror, sharedLogEnabled } from './shared-log';
import { getFallbackStore, getStore } from './store';

/**
 * Runtime side of PegaFraude Sentinel: one detector per server instance (kept on globalThis so
 * every route module shares it), the rate limiter and alert dispatch.
 */
const g = globalThis as typeof globalThis & { __pegafraudeSentinel?: Sentinel };

export function getSentinel(): Sentinel {
  g.__pegafraudeSentinel ??= new Sentinel();
  return g.__pegafraudeSentinel;
}

/** Runs `fn` after the response when inside a request scope, otherwise fire and forget. */
function later(fn: () => Promise<void>): void {
  try {
    after(fn);
  } catch {
    // Outside a request scope (should not happen in a route).
    void fn();
  }
}

async function alertFor(list: readonly Ocorrencia[], shared: MirrorResult | null): Promise<void> {
  for (const inc of incidentesParaAlertar(list, shared)) await sendAlert(inc);
}

/**
 * Hook every route uses for occurrences. After the response: mirror events and incidents to the
 * shared log (when Upstash is configured, 1 s timeout), then send the alerts. Never affects the
 * response or the verdict.
 */
export function dispatch(ocorrencias: Ocorrencia | Ocorrencia[]): void {
  const list = Array.isArray(ocorrencias) ? ocorrencias : [ocorrencias];
  if (list.length === 0) return;
  if (!sharedLogEnabled() && !list.some((o) => o.novoIncidente && o.incidente && !o.incidente.simulado)) return;
  later(async () => {
    try {
      await alertFor(list, await mirror(list));
    } catch (err) {
      console.error('[sentinel] dispatch failed (ignored)', err);
    }
  });
}

/** Like dispatch, but waits for the shared write (the simulation, so the next GET shows it on any instance). */
export async function dispatchNow(ocorrencias: Ocorrencia[]): Promise<MirrorResult | null> {
  const shared = await mirror(ocorrencias);
  later(() =>
    alertFor(ocorrencias, shared).catch((err) => {
      console.error('[sentinel] dispatch failed (ignored)', err);
    }),
  );
  return shared;
}

/** Records an observation without ever failing the request it belongs to. */
export function observe(fn: (s: Sentinel, now: Date) => Ocorrencia | Ocorrencia[]): void {
  try {
    dispatch(fn(getSentinel(), new Date()));
  } catch (err) {
    console.error('[sentinel] observation failed (ignored)', err);
  }
}

export interface Guard {
  ipHash: string;
  /** A 429 response to return as is, or null when the request may proceed. */
  blocked: Response | null;
}

/**
 * Applies the per-IP and global limits of `rota`. If the store errors, the in-memory counters
 * decide instead and `limiter_indisponivel` is logged (≥ 3 in 5 min open an incident). Verdicts
 * never depend on this: they stay fail-closed on their own.
 */
export async function guard(request: Request, rota: RotaLimitada): Promise<Guard> {
  const ipHash = requestIpHash(request);
  const lim = LIMITES[rota];
  if (!lim) {
    console.error(`[sentinel] no rate limit configured for ${rota}: request not limited`);
    return { ipHash, blocked: null };
  }
  const store = getStore();
  const out = await applyLimits(store, { rota, ipHash, porIp: lim.porIp, global: lim.global, windowMs: JANELA_LIMITE_MS }, Date.now, getFallbackStore());
  if (out.storeFailed) {
    console.error(`[sentinel] rate-limit store (${store.kind}) failed, using in-memory counters`, out.error instanceof Error ? out.error.message : out.error);
    observe((s, now) => s.limiterDown(ipHash, rota, out.storeFailed!, now));
  }
  if (out.allowed) return { ipHash, blocked: null };
  const escopo = out.escopo ?? 'ip';
  observe((s, now) => s.limitExceeded(ipHash, rota, escopo, escopo === 'ip' ? lim.porIp : lim.global, now));
  const retry = String(out.retryAfter ?? 60);
  return {
    ipHash,
    blocked: Response.json(
      { erro: MSG_LIMITE, tenteEmSegundos: Number(retry) },
      { status: 429, headers: { 'Retry-After': retry, 'Cache-Control': 'no-store' } },
    ),
  };
}
