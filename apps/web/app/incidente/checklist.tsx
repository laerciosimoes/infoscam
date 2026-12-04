'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CopyButton } from '../copy-button';
import { useViewMode } from '../view-mode';
import type { Etapa, Modelo, Papel } from './roteiro';

interface StageTitle {
  tituloCompleto: string;
  defaultOpen?: boolean;
}

const STAGE_TITLES: Record<string, StageTitle> = {
  e1: {
    tituloCompleto: '0–5 min · Detectar e conter',
    defaultOpen: true,
  },
  e2: {
    tituloCompleto: '5–15 min · Revogar e preservar evidências',
  },
  e3: {
    tituloCompleto: '15–30 min · Avisar investidores e conferir o alerta',
  },
};

export function IncidentTimeline({
  etapas,
  papeis,
  modelos,
  evidencias,
  ajuda,
}: {
  etapas: Etapa[];
  papeis: Papel[];
  modelos: Modelo[];
  evidencias: string[];
  ajuda: { passo: string; como: string }[];
}) {
  const { demoTourActive, startDemoTour } = useViewMode();
  const [feitos, setFeitos] = useState<Set<string>>(() => new Set());
  const total = etapas.reduce((n, e) => n + e.passos.length, 0);

  const toggle = (id: string) =>
    setFeitos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const modelosPorEtapa: Record<string, Modelo[]> = {
    e1: [],
    e2: modelos.filter((m) => ['m1', 'm2', 'm3'].includes(m.id)),
    e3: modelos.filter((m) => ['m4', 'm5'].includes(m.id)),
  };

  return (
    <>
      <section aria-labelledby="timeline-heading">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <h2 id="timeline-heading" style={{ margin: 0 }}>
              Roteiro dos primeiros 30 minutos
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.84rem' }}>
              Marcações manuais do operador (distintas dos eventos confirmados automaticamente pelo sistema acima)
            </p>
          </div>
          <div className="row">
            <span className="chip mod" aria-live="polite">
              Marcação manual: {feitos.size} de {total} tarefas
            </span>
            {feitos.size > 0 && (
              <button type="button" onClick={() => setFeitos(new Set())}>
                Limpar
              </button>
            )}
          </div>
        </div>

        {etapas.map((e) => {
          const meta = STAGE_TITLES[e.id] ?? { tituloCompleto: `${e.faixa} · ${e.titulo}` };
          const stageModels = modelosPorEtapa[e.id] ?? [];
          const stageHelp = ajuda.filter((a) => a.passo.startsWith(e.faixa));
          const doneInStage = e.passos.filter((p) => feitos.has(p.id)).length;

          return (
            <details className="card disclosure" key={e.id} open={Boolean(meta.defaultOpen)}>
              <summary>
                <span className="row" style={{ gap: 10 }}>
                  <span>{meta.tituloCompleto}</span>
                  <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 400 }}>
                    ({doneInStage}/{e.passos.length} tarefas manuais)
                  </span>
                </span>
              </summary>
              <div className="disclosure-body">
                <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.86rem' }}>
                  <strong>{meta.tituloCompleto}</strong>
                </p>

                <ul className="checklist" style={{ marginTop: 0 }}>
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

                {e.id === 'e2' && (
                  <div className="subpanel" style={{ marginTop: 14 }}>
                    <strong>Evidências a preservar</strong>
                    <ul className="plain" style={{ margin: '6px 0 0', fontSize: '0.88rem' }}>
                      {evidencias.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {stageHelp.length > 0 && (
                  <div className="subpanel" style={{ marginTop: 12 }}>
                    <strong>Apoio do InfoScam nesta etapa</strong>
                    <ul className="plain" style={{ margin: '6px 0 0', fontSize: '0.88rem' }}>
                      {stageHelp.map((h) => (
                        <li key={h.passo}>
                          <strong>{h.passo}:</strong> {h.como}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {stageModels.length > 0 && (
                  <div className="fields" style={{ marginTop: 12 }}>
                    {stageModels.map((m) => (
                      <div className="subpanel" key={m.id}>
                        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                          <strong>{m.titulo}</strong>
                          <CopyButton text={m.texto} label="Copiar modelo" />
                        </div>
                        <pre className="modelo-texto" style={{ margin: 0 }}>{m.texto}</pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </section>

      <details className="card disclosure">
        <summary>Papéis na sala de crise e registros operacionais</summary>
        <div className="disclosure-body">
          <div className="grid-cards">
            {papeis.map((p) => (
              <div className="subpanel" key={p.nome}>
                <strong>{p.nome}</strong>
                <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.88rem' }}>{p.faz}</p>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <Link href="/sentinel">Monitoramento Sentinel →</Link>
            <a
              href="https://github.com/laerciosimoes/infoscam/blob/main/docs/roteiro-30-min.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              Roteiro em texto (Markdown)
            </a>
          </div>
        </div>
      </details>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <strong>Conferir efeito na visão do investidor</strong>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              Abre o verificador com o código IS-482913 preenchido e aguarda você clicar em Verificar.
            </p>
          </div>
          <Link href="/verificar?q=IS-482913" className="button-link primary">
            Ver o que aparece para o investidor →
          </Link>
        </div>
      </div>

      {!demoTourActive && (
        <div className="tour-offer">
          <span className="muted">Avaliando o projeto?</span>
          <button type="button" onClick={startDemoTour}>
            Percorrer a demonstração em 4 passos
          </button>
        </div>
      )}
    </>
  );
}

export function Checklist({ etapas }: { etapas: Etapa[] }) {
  return <IncidentTimeline etapas={etapas} papeis={[]} modelos={[]} evidencias={[]} ajuda={[]} />;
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
