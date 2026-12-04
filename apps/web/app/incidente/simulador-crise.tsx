'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';
import { LinaPose } from '../lina-pose';

export function SimuladorCrise({ origem }: { origem?: string }) {
  const [cb, setCb] = useState<CircuitBreakerSnapshot | null>(null);
  const [busy, setBusy] = useState(false);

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
    try {
      const r = await fetch('/api/circuit-breaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ acao }),
      });
      if (r.ok) setCb((await r.json()) as CircuitBreakerSnapshot);
    } finally {
      setBusy(false);
    }
  }

  const ativo = Boolean(cb?.ativo);
  const targetChannel = cb?.canalRevogado?.value ?? 'IS-482913';

  return (
    <>
      <section aria-live="polite" className="lina-stage">
        <div className={`card lina with-pose ${ativo ? 'perigo' : 'idle'}`} style={{ marginTop: 0 }}>
          <LinaPose pose="prancheta" />
          <div>
            <div className="row" style={{ marginBottom: 6 }}>
              <span className={`chip ${ativo ? 'fail' : 'ok'}`}>
                {ativo ? 'Contingência ativa · Canal revogado' : 'Roteiro pronto · Operação normal'}
              </span>
              {origem === 'laboratorio' && (
                <span className="chip pending">Contexto mantido do Laboratório</span>
              )}
            </div>
            <p className="lina-lead-title">
              {ativo
                ? 'O disjuntor suspendeu o código IS-482913. Próxima etapa: confirmar contenção (0–5 min) e avisar investidores.'
                : 'Se um canal for comprometido, o comandante abre a sala em até 5 min enquanto técnico e jurídico contêm e preservam provas.'}
            </p>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
              {ativo
                ? 'Use os passos abaixo na ordem e confira depois o estado atualizado no Verificador.'
                : 'Você pode simular uma contenção automática aqui ou seguir a linha do tempo expansível em três etapas.'}
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="crise-sim-heading">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 id="crise-sim-heading" style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>
              Integração ao vivo: Contenção → Revogação → Verificação
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
              Ao simular contenção, o Circuit Breaker suspende preventivamente o código{' '}
              <span className="mono">{targetChannel}</span> para que a banca teste o efeito no Verificador.
            </p>
          </div>
        </div>

        <div className="row" style={{ marginTop: 14 }}>
          <button type="button" className="primary" disabled={busy} onClick={() => void acionar('disparar_ddos')}>
            {busy ? 'Acionando…' : ativo ? 'Reexecutar simulação de crise' : 'Simular contenção e revogação'}
          </button>
          {ativo && (
            <button type="button" disabled={busy} onClick={() => void acionar('restaurar')}>
              Restaurar canal normal
            </button>
          )}
          <Link href={`/verificar?q=${encodeURIComponent(targetChannel)}`} className="button-link">
            Ver situação do canal →
          </Link>
        </div>

        {ativo && cb?.etapas30Min && cb.etapas30Min.length > 0 && (
          <div className="grid-cards" style={{ marginTop: 14 }}>
            {cb.etapas30Min.map((e) => (
              <div className="subpanel" key={e.faixa}>
                <span className="chip ok">{e.faixa} · Concluída</span>
                <h3 className="card-title" style={{ marginTop: 8 }}>{e.titulo}</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>{e.detalhe}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
