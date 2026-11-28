import { LIMITES, type Incidente, type SentinelEvent, type SentinelSnapshot } from '@pegafraude/core';
import type { View } from '@/app/sentinel/panel';
import { alertWebhook } from './alert';
import { getSentinel } from './limiter';
import { getStore } from './store';

/** Events shown publicly (newest first). Everything in them is already masked at write time. */
export const EVENTOS_PUBLICOS = 100;

/** The public API shows only the first 8 hex chars of the IP HMAC (hashes and links still verify server-side). */
export const shortHash = (h: string) => h.slice(0, 8);

/** Public, read-only view of this instance's Sentinel state: masked events, incidents, chain status. */
export function publicView(snap: SentinelSnapshot = getSentinel().snapshot()) {
  // `satisfies View`: the panel's parser and this API cannot drift apart silently.
  return {
    instancia: 'eventos e incidentes desta instância do servidor (memória, últimos 500)',
    armazenamentoLimites: getStore().kind,
    alertaConfigurado: alertWebhook() !== null,
    limites: Object.values(LIMITES),
    /** Shows tampering with this instance's in-memory log; not anchored anywhere external. */
    cadeiaValida: snap.cadeiaValida,
    cadeia: { ultimoHash: snap.ultimoHash, total: snap.total },
    incidentes: snap.incidentes.map((i): Incidente => ({ ...i, ipHash: shortHash(i.ipHash) })),
    eventos: snap.eventos
      .slice(-EVENTOS_PUBLICOS)
      .reverse()
      .map((e): SentinelEvent => ({ ...e, ipHash: shortHash(e.ipHash) })),
  } satisfies View;
}

export type PublicView = ReturnType<typeof publicView>;
