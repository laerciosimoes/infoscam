'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';
import { LinaPose } from '../lina-pose';
import { useViewMode } from '../view-mode';

const timeFmt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Sao_Paulo',
});

export function SimuladorCrise({ origem }: { origem?: string }) {
  const { notifyContainmentChange, syncContainmentActive } = useViewMode();
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [simulatedThisSession, setSimulatedThisSession] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/circuit-breaker', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: CircuitBreakerSnapshot | null) => {
        if (cancelled || !snap) return;
        setCb(snap);
        syncContainmentActive(Boolean(snap.ativo));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [syncContainmentActive]);

  async function acionar(acao: 'disparar_ddos' | 'restaurar') {
    setBusy(true);
    setErro(null);
    try {
      const r = await fetch('/api/circuit-breaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ acao }),
      });
      if (!r.ok) {
        setErro('Não foi possível atualizar a contenção agora.');
        return;
      }
      const snap = (await r.json()) as CircuitBreakerSnapshot;
      setCb(snap);
      setSimulatedThisSession(acao === 'disparar_ddos');
      syncContainmentActive(Boolean(snap.ativo));
      notifyContainmentChange(snap.canalRevogado?.value ?? 'IS-482913');
    } catch {
      setErro('Não foi possível atualizar a contenção agora.');
    } finally {
      setBusy(false);
    }
  }

  const ativo = Boolean(cb?.ativo);
  const targetChannel = cb?.canalRevogado?.value ?? 'IS-482913';
  const acionadoEmFmt = cb?.acionadoEm ? timeFmt.format(new Date(cb.acionadoEm)) : null;

  return (
    <>
      <section aria-live="polite" className="lina-stage">
        <div className={`card lina with-pose ${ativo ? 'perigo' : 'idle'}`} style={{ marginTop: 0 }}>
          <LinaPose pose="prancheta" />
          <div>
            <div className="row" style={{ marginBottom: 6 }}>
              <span className={`chip ${ativo ? 'fail' : 'ok'}`}>
                {ativo ? `Canal revogado · ${targetChannel}` : `Operação normal · ${targetChannel}`}
              </span>
              {origem === 'laboratorio' && <span className="chip pending">Aberto a partir do Laboratório</span>}
            </div>
            <p className="lina-lead-title">
              <strong>Lina:</strong>{' '}
              {ativo
                ? `O código ${targetChannel} foi suspenso pelo sistema. Confira agora o alerta que o investidor recebe.`
                : `O código ${targetChannel} ainda consta como ativo. Consulte o código atual ou simule a contenção para revogá-lo.`}
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="crise-sim-heading">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
          <div>
            <h2 id="crise-sim-heading" style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>
              Código do exercício: <span className="mono">{targetChannel}</span>
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
              {ativo
                ? `Revogação confirmada${acionadoEmFmt ? ` em ${acionadoEmFmt}` : ''}: consultas ao código ${targetChannel} passam a indicar canal desativado.`
                : `Estado atual: ativo no registro de demonstração. Você pode consultar o estado antes ou simular a contenção agora.`}
            </p>
          </div>
          <span className={`chip ${ativo ? 'fail' : 'ok'}`}>
            {ativo ? 'Revogado' : 'Ativo'}
          </span>
        </div>

        {erro && <p className="error" style={{ margin: '8px 0 0' }}>{erro}</p>}

        <div className="row" style={{ marginTop: 12 }}>
          {ativo ? (
            <>
              <Link href={`/verificar?q=${encodeURIComponent(targetChannel)}`} className="button-link primary">
                Ver o alerta que o investidor recebe →
              </Link>
              <button type="button" disabled={busy} onClick={() => void acionar('disparar_ddos')}>
                {busy ? 'Executando…' : 'Reexecutar contenção'}
              </button>
              <button type="button" disabled={busy} onClick={() => void acionar('restaurar')}>
                Restaurar operação normal
              </button>
            </>
          ) : (
            <>
              <Link href={`/verificar?q=${encodeURIComponent(targetChannel)}`} className="button-link">
                Consultar código ativo
              </Link>
              <button type="button" className="primary" disabled={busy} onClick={() => void acionar('disparar_ddos')}>
                {busy ? 'Executando…' : 'Simular contenção'}
              </button>
            </>
          )}
        </div>

        {ativo && (
          <div className="subpanel" style={{ marginTop: 14, borderLeft: '3px solid var(--destructive)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>
                {simulatedThisSession ? 'Eventos confirmados pelo sistema nesta sessão' : 'Eventos confirmados pelo sistema'}
              </strong>
              <span className="chip fail">Canal revogado: {targetChannel}</span>
            </div>
            <dl className="kv" style={{ marginBottom: cb?.etapas30Min?.length ? 12 : 0 }}>
              <dt>Código suspenso</dt>
              <dd className="mono">{targetChannel}</dd>
              {cb?.incidenteId && (
                <>
                  <dt>Incidente</dt>
                  <dd className="mono">{cb.incidenteId}</dd>
                </>
              )}
              {acionadoEmFmt && (
                <>
                  <dt>Horário da revogação</dt>
                  <dd>{acionadoEmFmt}</dd>
                </>
              )}
            </dl>

            {cb?.etapas30Min && cb.etapas30Min.length > 0 && (
              <div className="grid-cards">
                {cb.etapas30Min.map((e) => (
                  <div className="subpanel" key={e.faixa}>
                    <span className="chip ok">{e.faixa} · Confirmado pelo sistema</span>
                    <h3 className="card-title" style={{ marginTop: 8 }}>{e.titulo}</h3>
                    <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>{e.detalhe}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
