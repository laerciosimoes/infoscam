import { LIMIARES, LIMITES, type Incidente, type SentinelEvent, type SentinelSnapshot } from '@pegafraude/core';
import type { View } from '@/app/sentinel/panel';
import { alertWebhook } from './alert';
import { getSentinel } from './limiter';
import { readShared, sharedLogEnabled } from './shared-log';
import { getStore } from './store';

export const EVENTOS_PUBLICOS = 100;
export const shortHash = (h: string) => h.slice(0, 8);

const INSTANCIA = {
  upstash: `log compartilhado entre as instâncias do servidor (Upstash Redis, últimos ${LIMIARES.maxEventos})`,
  memoria: `eventos e incidentes desta instância do servidor (memória, últimos ${LIMIARES.maxEventos})`,
  falha: `log compartilhado indisponível agora: mostrando eventos e incidentes desta instância do servidor (memória, últimos ${LIMIARES.maxEventos})`,
};

export async function publicView() {
  let snap: SentinelSnapshot;
  let armazenamentoEventos: 'upstash' | 'memoria' = 'memoria';
  let instancia = INSTANCIA.memoria;
  const localSnap = getSentinel().snapshot();
  if (sharedLogEnabled()) {
    try {
      snap = await readShared();
      armazenamentoEventos = 'upstash';
      instancia = INSTANCIA.upstash;
    } catch (err) {
      console.error('[sentinel] shared log read failed, showing this instance', err instanceof Error ? err.message : err);
      snap = localSnap;
      instancia = INSTANCIA.falha;
    }
  } else {
    snap = localSnap;
  }

  // Simulated events live in their own isolated ring so they never evict real evidence (AUD-005).
  const todosEventos = [...snap.eventos, ...(localSnap.eventosSimulados ?? [])]
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, EVENTOS_PUBLICOS)
    .map((e): SentinelEvent => ({ ...e, ipHash: shortHash(e.ipHash) }));

  const porId = new Map<string, Incidente>();
  for (const inc of [...snap.incidentes, ...localSnap.incidentes]) {
    if (!porId.has(inc.id)) porId.set(inc.id, { ...inc, ipHash: shortHash(inc.ipHash) });
  }
  const incidentes = [...porId.values()].sort((a, b) => b.ultimoVisto.localeCompare(a.ultimoVisto));

  return {
    instancia,
    armazenamentoEventos,
    armazenamentoLimites: getStore().kind,
    alertaConfigurado: alertWebhook() !== null,
    limites: Object.values(LIMITES),
    cadeiaValida: snap.cadeiaValida,
    cadeia: { ultimoHash: snap.ultimoHash, total: snap.total },
    incidentes,
    eventos: todosEventos,
  } satisfies View;
}

export type PublicView = Awaited<ReturnType<typeof publicView>>;
