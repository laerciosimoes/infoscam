'use client';

import { useState } from 'react';
import { CopyButton } from '../copy-button';
import type { Etapa, Modelo } from './roteiro';

/** Interactive checklist: state lives only in this browser tab (nothing is sent or stored). */
export function Checklist({ etapas }: { etapas: Etapa[] }) {
  const [feitos, setFeitos] = useState<Set<string>>(() => new Set());
  const total = etapas.reduce((n, e) => n + e.passos.length, 0);
  const toggle = (id: string) =>
    setFeitos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted" aria-live="polite">{feitos.size} de {total} passos feitos</span>
        {feitos.size > 0 && (
          <button type="button" onClick={() => setFeitos(new Set())}>
            Limpar
          </button>
        )}
      </div>
      {etapas.map((e) => (
        <section className="card" key={e.id}>
          <h3 className="card-title">
            <span className="chip pending">{e.faixa}</span> {e.titulo}
          </h3>
          <ul className="checklist">
            {e.passos.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={feitos.has(p.id)} onChange={() => toggle(p.id)} />
                  <span className={feitos.has(p.id) ? 'done' : undefined}>
                    <strong>{p.quem}:</strong> {p.texto}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function ModeloCard({ modelo }: { modelo: Modelo }) {
  return (
    <details className="card modelo">
      <summary>{modelo.titulo}</summary>
      <pre className="modelo-texto">{modelo.texto}</pre>
      <CopyButton text={modelo.texto} label="Copiar modelo" />
    </details>
  );
}
