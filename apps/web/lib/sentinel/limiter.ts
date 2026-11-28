import {
  applyLimits,
  JANELA_LIMITE_MS,
  LIMITES,
  MSG_LIMITE,
  Sentinel,
  type Ocorrencia,
  type RotaLimitada,
} from '@pegafraude/core';
import { after } from 'next/server';
import { sendAlert } from './alert';
import { requestIpHash } from './ip';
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

/** Sends an alert (after the response) for every occurrence that opened a new incident. */
export function dispatch(ocorrencias: Ocorrencia | Ocorrencia[]): void {
  const list = Array.isArray(ocorrencias) ? ocorrencias : [ocorrencias];
  for (const o of list) {
    // Simulated incidents never page the team: they only show on /sentinel.
    if (!o.novoIncidente || !o.incidente || o.incidente.simulado) continue;
    const inc = o.incidente;
    try {
      after(() => sendAlert(inc));
    } catch {
      // Outside a request scope (should not happen in a route): fire and forget.
      void sendAlert(inc);
    }
  }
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
