'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Incidente, SentinelEvent } from '@infoscam/core';

type Cenario = 'forca_bruta' | 'rajada' | 'sondagem';

/** Shape of GET /api/sentinel/eventos (lib/sentinel/view.ts checks it with `satisfies View`). */
export interface View {
  instancia: string;
  /** Where the events and incidents shown come from: the shared log (Upstash) or this instance's memory. */
  armazenamentoEventos: 'upstash' | 'memoria';
  limites: readonly { rota: string; porIp: number; global: number }[];
  armazenamentoLimites: 'upstash' | 'memoria';
  alertaConfigurado: boolean;
  cadeiaValida: boolean;
  cadeia: { ultimoHash: string; total: number };
  incidentes: Incidente[];
  eventos: SentinelEvent[];
}

const CENARIOS: { id: Cenario; label: string; nota: string }[] = [
  { id: 'forca_bruta', label: 'Simular força bruta', nota: '6 códigos de sessão errados: abre incidente de gravidade alta (só no painel; simulação nunca dispara o alerta do time).' },
  { id: 'rajada', label: 'Simular rajada', nota: '12 consultas NÃO RECONHECIDO e o limite estourado em 3 rotas: incidente médio.' },
  {
    id: 'sondagem',
    label: 'Simular sondagem',
    nota: '16 entradas quase idênticas: evento de sondagem do limiar. Repetições em menos de 1 minuto são agrupadas numa linha só; 3 eventos médios da mesma origem em 5 minutos abrem um incidente, que fica aberto por 15 minutos.',
  },
];

const POLL_MS = 15_000;

const horaFmt = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Sao_Paulo',
});

function hora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : horaFmt.format(d);
}

function isView(x: unknown): x is View {
  const v = x as View | null;
  if (!v || typeof v !== 'object') return false;
  // An older instance (rolling deploy) does not send it: that one only has its memory.
  if (v.armazenamentoEventos !== 'upstash') v.armazenamentoEventos = 'memoria';
  return Array.isArray(v.eventos) && Array.isArray(v.incidentes) && typeof v.cadeiaValida === 'boolean' && typeof v.cadeia?.total === 'number';
}

/** Newest first, unique by id (ids carry a random suffix, so instances do not collide): incidents from this tab's simulations stay visible even if a poll hits another instance. */
function mergeIncidents(a: Incidente[], b: Incidente[]): Incidente[] {
  const byId = new Map<string, Incidente>();
  for (const i of [...b, ...a]) {
    const cur = byId.get(i.id);
    if (!cur || i.contagem > cur.contagem) byId.set(i.id, i);
  }
  return [...byId.values()].sort((x, y) => y.ultimoVisto.localeCompare(x.ultimoVisto));
}

export function SentinelPanel() {
  const [view, setView] = useState<View | null>(null);
  const [mine, setMine] = useState<Incidente[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState<Cenario | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/sentinel/eventos', { cache: 'no-store' });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok || !isView(data)) {
        setErro(typeof (data as { erro?: unknown } | null)?.erro === 'string' ? (data as { erro: string }).erro : 'não foi possível carregar o painel agora');
        return;
      }
      setErro(null);
      setView(data);
    } catch {
      setErro('não foi possível carregar o painel agora');
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  async function simular(cenario: Cenario) {
    setBusy(cenario);
    setAviso(null);
    try {
      const res = await fetch('/api/sentinel/simular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cenario }),
      });
      const data = (await res.json().catch(() => null)) as { incidentes?: Incidente[]; painel?: unknown; erro?: string; eventosGerados?: SentinelEvent[] } | null;
      if (!res.ok || !data || !isView(data.painel)) {
        setAviso(typeof data?.erro === 'string' ? data.erro : 'a simulação não respondeu; tente de novo');
        return;
      }
      setView(data.painel);
      const novos = Array.isArray(data.incidentes) ? data.incidentes : [];
      setMine((m) => mergeIncidents(m, novos));
      const n = data.eventosGerados?.length ?? 0;
      setAviso(
        novos.length
          ? `Simulação registrada: ${n} evento(s) novo(s), incidente ${novos.map((i) => i.id).join(', ')}.`
          : `Simulação registrada: ${n} evento(s) novo(s). Eventos repetidos em menos de 1 minuto são agrupados.`,
      );
    } catch {
      setAviso('a simulação não respondeu; tente de novo');
    } finally {
      setBusy(null);
    }
  }

  const incidentes = mergeIncidents(view?.incidentes ?? [], mine);
  const compartilhado = view?.armazenamentoEventos === 'upstash';
  const onde = compartilhado ? 'no log compartilhado' : 'nesta instância';

  return (
    <>
      <h2>Simular um ataque</h2>
      <div className="card">
        <p style={{ marginTop: 0 }}>
          Os botões injetam eventos sintéticos, marcados como <span className="chip sev simulado">simulado</span>, direto no
          detector. Nenhum tráfego real é gerado e os contadores de limite de verdade não são tocados.
        </p>
        <div className="row examples">
          {CENARIOS.map((c) => (
            <button key={c.id} type="button" className={c.id === 'forca_bruta' ? 'primary' : undefined} disabled={busy !== null} onClick={() => void simular(c.id)} title={c.nota}>
              {busy === c.id ? 'Simulando…' : c.label}
            </button>
          ))}
        </div>
        <ul className="plain motivos">
          {CENARIOS.map((c) => (
            <li key={c.id}>
              <strong>{c.label}:</strong> {c.nota}
            </li>
          ))}
        </ul>
        <p aria-live="polite" className="muted" style={{ marginBottom: 0 }}>
          {aviso}
        </p>
      </div>

      <h2>Incidentes</h2>
      {erro && <p className="error">{erro}</p>}
      {incidentes.length === 0 ? (
        <p className="muted">Nenhum incidente aberto {onde}. Experimente “Simular força bruta”.</p>
      ) : (
        incidentes.map((i) => (
          <div className={`card incidente ${i.severidade}`} key={i.id}>
            <div className="row">
              <strong className="mono">{i.id}</strong>
              <span className={`chip sev ${i.severidade}`}>gravidade {i.severidade}</span>
              {i.simulado && <span className="chip sev simulado">simulado</span>}
            </div>
            <p style={{ margin: '6px 0' }}>{i.titulo}</p>
            <dl className="kv">
              <dt>Origem (HMAC)</dt>
              <dd className="mono">{i.ipHash}</dd>
              <dt>Primeira vez</dt>
              <dd>{hora(i.primeiroVisto)}</dd>
              <dt>Última vez</dt>
              <dd>{hora(i.ultimoVisto)}</dd>
              <dt>Eventos registrados</dt>
              <dd>{i.contagem}</dd>
            </dl>
            <p style={{ marginBottom: 0 }}>
              <Link href={i.runbook}>Abrir o roteiro de resposta (30 min)</Link>
            </p>
          </div>
        ))
      )}

      <h2>Eventos recentes</h2>
      {view && (
        <div className="row" style={{ marginBottom: 8 }}>
          <span className={`chip ${view.cadeiaValida ? 'ok' : 'fail'}`}>
            {view.cadeiaValida ? `cadeia de hash íntegra ${onde}` : `cadeia de hash QUEBRADA ${onde}`}
          </span>
          <span className="muted" style={{ fontSize: '0.85rem' }}>
            {view.cadeia.total} evento(s) {compartilhado ? 'no log compartilhado' : 'desde o início desta instância'} · eventos em{' '}
            {compartilhado ? 'Upstash Redis (iguais em todas as instâncias)' : 'memória'} · limites em{' '}
            {view.armazenamentoLimites === 'upstash' ? 'Upstash Redis' : 'memória'} · alerta por webhook{' '}
            {view.alertaConfigurado ? 'configurado' : 'não configurado (só painel e logs)'}
          </span>
        </div>
      )}
      {view && view.eventos.length === 0 && <p className="muted">Nenhum evento ainda.</p>}
      {view && view.eventos.length > 0 && (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="sim table-stack-mobile">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Evento</th>
                <th>Rota</th>
                <th>Origem</th>
                <th>Detalhe</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {view.eventos.slice(0, 50).map((e) => (
                <tr key={e.hash}>
                  <td className="nowrap-cell" data-label="Hora">{hora(e.ts)}</td>
                  <td className="mono stack-full" data-label="Evento">
                    {e.tipo}
                    {e.simulado && (
                      <>
                        {' '}
                        <span className="chip sev simulado">simulado</span>
                      </>
                    )}
                  </td>
                  <td className="mono nowrap-cell" data-label="Rota">{e.rota}</td>
                  <td className="mono nowrap-cell" data-label="Origem">{e.ipHash.slice(0, 8)}…</td>
                  <td className="stack-full" data-label="Detalhe">{e.detalhe}</td>
                  <td className="mono nowrap-cell" data-label="Hash" title={`prevHash ${e.prevHash}`}>
                    {e.hash.slice(0, 10)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: '0.85rem' }}>
        Dados brutos: <a href="/api/sentinel/eventos">/api/sentinel/eventos</a>. {view?.instancia ? `Fonte: ${view.instancia}. ` : ''}
        Com o Upstash Redis configurado, cada instância detecta sozinha e copia os eventos e incidentes resultantes (já
        mascarados) para um log compartilhado, com a própria cadeia de hash (últimos 500); sem ele, cada instância mostra
        a sua memória. A cadeia mostra adulteração do log exibido; ela não é ancorada fora do servidor.
      </p>
    </>
  );
}
