import { LIMIARES, LIMITES, type Incidente, type SentinelEvent, type SentinelSnapshot } from '@pegafraude/core';
import type { View } from '@/app/sentinel/panel';
import { alertWebhook } from './alert';
import { getSentinel } from './limiter';
import { readShared, sharedLogEnabled } from './shared-log';
import { getStore } from './store';

/** Events shown publicly (newest first). Everything in them is already masked at write time. */
export const EVENTOS_PUBLICOS = 100;

/** The public API shows only the first 8 hex chars of the IP HMAC (hashes and links still verify server-side). */
export const shortHash = (h: string) => h.slice(0, 8);

const INSTANCIA = {
  upstash: `log compartilhado entre as instâncias do servidor (Upstash Redis, últimos ${LIMIARES.maxEventos})`,
  memoria: `eventos e incidentes desta instância do servidor (memória, últimos ${LIMIARES.maxEventos})`,
  falha: `log compartilhado indisponível agora: mostrando eventos e incidentes desta instância do servidor (memória, últimos ${LIMIARES.maxEventos})`,
};

/**
 * Public, read-only view of the Sentinel log: masked events, incidents and chain status. Reads
 * the shared log (Upstash) when configured; if that read fails, falls back to this instance's
 * memory and says so in `instancia`.
 */
export async function publicView() {
  let snap: SentinelSnapshot;
  let armazenamentoEventos: 'upstash' | 'memoria' = 'memoria';
  let instancia = INSTANCIA.memoria;
  if (sharedLogEnabled()) {
    try {
      snap = await readShared();
      armazenamentoEventos = 'upstash';
      instancia = INSTANCIA.upstash;
    } catch (err) {
      console.error('[sentinel] shared log read failed, showing this instance', err instanceof Error ? err.message : err);
      snap = getSentinel().snapshot();
      instancia = INSTANCIA.falha;
    }
  } else {
    snap = getSentinel().snapshot();
  }
  // `satisfies View`: the panel's parser and this API cannot drift apart silently.
  return {
    instancia,
    armazenamentoEventos,
    armazenamentoLimites: getStore().kind,
    alertaConfigurado: alertWebhook() !== null,
    limites: Object.values(LIMITES),
    /** Shows tampering with the log being shown (shared or this instance's); not anchored anywhere external. */
    cadeiaValida: snap.cadeiaValida,
    cadeia: { ultimoHash: snap.ultimoHash, total: snap.total },
    incidentes: snap.incidentes.map((i): Incidente => ({ ...i, ipHash: shortHash(i.ipHash) })),
    eventos: snap.eventos
      .slice(-EVENTOS_PUBLICOS)
      .reverse()
      .map((e): SentinelEvent => ({ ...e, ipHash: shortHash(e.ipHash) })),
  } satisfies View;
}

export type PublicView = Awaited<ReturnType<typeof publicView>>;
