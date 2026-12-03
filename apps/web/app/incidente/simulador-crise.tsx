'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot } from '@infoscam/core';

export function SimuladorCrise() {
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

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span className={`chip ${cb?.ativo ? 'fail' : 'ok'}`}>
            {cb?.ativo ? 'SIMULAÇÃO ATIVA · MODO DE CONTINGÊNCIA' : 'SIMULADOR DE RESPOSTA AUTOMATIZADA (30 MIN)'}
          </span>
          <h2 style={{ margin: '8px 0 4px' }}>Acionamento ao Vivo: Contenção → Revogação → Alerta</h2>
          <p className="muted" style={{ margin: 0 }}>
            Dispare um incidente simulado para ver o Disjuntor (Circuit Breaker) executar automaticamente os três
            estágios dos primeiros 30 minutos e suspender <span className="mono">IS-482913</span> no Verificador.
          </p>
        </div>
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={() => void acionar('disparar_ddos')}>
            {busy ? 'Acionando…' : 'Disparar Simulador de Crise (30 min)'}
          </button>
          {cb?.ativo && (
            <button type="button" disabled={busy} onClick={() => void acionar('restaurar')}>
              Restaurar Operação
            </button>
          )}
        </div>
      </div>

      {cb?.ativo && cb.etapas30Min.length > 0 && (
        <div className="grid-cards" style={{ marginTop: 14 }}>
          {cb.etapas30Min.map((e) => (
            <div className="card" key={e.faixa} style={{ margin: 0 }}>
              <span className="chip ok">{e.faixa} · CONCLUÍDA</span>
              <h3 className="card-title" style={{ marginTop: 8 }}>{e.titulo}</h3>
              <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>{e.detalhe}</p>
            </div>
          ))}
        </div>
      )}

      <div className="row" style={{ marginTop: 12, gap: 16 }}>
        <Link href="/verificar?q=IS-482913">Testar código IS-482913 no Verificador →</Link>
        <Link href="/sentinel">Abrir logs encadeados SHA-256 no Sentinel SOC →</Link>
      </div>
    </div>
  );
}
