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
  const { isSoc } = useViewMode();
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [simulatedThisSession, setSimulatedThisSession] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function load() {
    try {
      const r = await fetch('/api/circuit-breaker', { cache: 'no-store' });
      if (r.ok) setCb((await r.json()) as CircuitBreakerSnapshot);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void load();
  }, []);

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
      setCb((await r.json()) as CircuitBreakerSnapshot);
      setSimulatedThisSession(acao === 'disparar_ddos');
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
                {ativo ? `Contenção ativa · Código ${targetChannel} suspenso` : 'Estado atual do canal · Operação normal'}
              </span>
              {origem === 'laboratorio' && (
                <span className="chip pending">Contexto mantido do Laboratório</span>
              )}
            </div>
            <p className="lina-lead-title">
              {ativo
                ? `O código ${targetChannel} foi suspenso pelo sistema. Confira na próxima consulta o que o investidor passa a ver.`
                : 'Neste exercício, a equipe vai suspender um código suspeito e conferir o que o investidor passa a ver.'}
            </p>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
              {ativo
                ? 'Abaixo estão os eventos confirmados pelo sistema e o roteiro de 30 minutos para a equipe acompanhar.'
                : 'Antes de simular, você pode consultar o estado atual do código ou clicar em Simular contenção.'}
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="crise-sim-heading">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 id="crise-sim-heading" style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>
              Canal do exercício: código <span className="mono">{targetChannel}</span> (Aurora Investimentos)
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
              {ativo
                ? `Incidente ativo${acionadoEmFmt ? ` desde ${acionadoEmFmt}` : ''}: o código ${targetChannel} passou a constar como REVOGADO no verificador.`
                : `Atualmente o código ${targetChannel} consta como ativo para fins de demonstração. Simule a contenção para revogá-lo preventivamente.`}
            </p>
          </div>
        </div>

        <div className="mini-timeline-3" aria-label="Como funciona este exercício em 3 momentos">
          <div className="mini-timeline-step">
            <span>0–5 min · Conter</span>
            <p>Simule a suspensão preventiva do código suspeito para interromper novos golpes.</p>
          </div>
          <div className="mini-timeline-step">
            <span>5–15 min · Revogar</span>
            <p>O sistema registra a revogação e preserva os eventos do incidente para a equipe.</p>
          </div>
          <div className="mini-timeline-step">
            <span>15–30 min · Conferir</span>
            <p>Volte ao Verificador e comprove o aviso de Canal revogado na consulta do investidor.</p>
          </div>
        </div>

        {erro && <p className="error" style={{ margin: '8px 0 0' }}>{erro}</p>}

        <div className="row" style={{ marginTop: 14 }}>
          <button type="button" className="primary" disabled={busy} onClick={() => void acionar('disparar_ddos')}>
            {busy ? 'Executando…' : ativo ? 'Reexecutar contenção' : 'Simular contenção'}
          </button>
          {ativo && (
            <button type="button" disabled={busy} onClick={() => void acionar('restaurar')}>
              Restaurar operação normal
            </button>
          )}
          <Link href={`/verificar?q=${encodeURIComponent(targetChannel)}`} className="button-link">
            {ativo
              ? `Conferir o canal após a contenção (${targetChannel}) →`
              : `Consultar estado atual (${targetChannel}) →`}
          </Link>
        </div>

        {ativo && (
          <div className="subpanel" style={{ marginTop: 14, borderLeft: '3px solid var(--destructive)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>
                {simulatedThisSession ? 'Eventos confirmados pelo sistema nesta sessão' : 'Eventos confirmados pelo sistema'}
              </strong>
              <span className="chip fail">Estado observado: REVOGADO</span>
            </div>
            <dl className="kv" style={{ marginBottom: cb?.etapas30Min?.length ? 12 : 0 }}>
              <dt>Canal afetado</dt>
              <dd className="mono">{targetChannel}</dd>
              {isSoc && cb?.incidenteId && (
                <>
                  <dt>Incidente</dt>
                  <dd className="mono">{cb.incidenteId}</dd>
                </>
              )}
              {acionadoEmFmt && (
                <>
                  <dt>Contido em</dt>
                  <dd>{acionadoEmFmt}</dd>
                </>
              )}
              <dt>Efeito na consulta</dt>
              <dd>O verificador preenche {targetChannel} e passa a exibir Canal revogado ao clicar em Verificar.</dd>
            </dl>

            {cb?.etapas30Min && cb.etapas30Min.length > 0 && (
              <div className="grid-cards">
                {cb.etapas30Min.map((e) => (
                  <div className="subpanel" key={e.faixa}>
                    <span className="chip ok">{e.faixa} · Confirmada pelo sistema</span>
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
