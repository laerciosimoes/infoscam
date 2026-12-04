'use client';

import { useViewMode } from './view-mode';

const AREAS: { area: 'investidor' | 'equipe'; label: string; short: string; title?: string }[] = [
  { area: 'investidor', label: 'Investidor', short: 'Investidor', title: 'Área do investidor: verificar mensagens e simular assinaturas' },
  { area: 'equipe', label: 'Equipe de segurança', short: 'Equipe', title: 'SOC e Engenharia: laboratório de correções e resposta a incidentes' },
];

/**
 * Global work-area switcher (`Investidor | Equipe de segurança`).
 */
export function AuthSlot() {
  const { area, switchArea } = useViewMode();

  return (
    <div className="mode-switch" role="group" aria-label="Área de trabalho">
      {AREAS.map((item) => {
        const ativo = area === item.area;
        return (
          <button
            key={item.area}
            type="button"
            title={item.title}
            onClick={() => switchArea(item.area)}
            className={`mode-switch-item${ativo ? ' is-active' : ''}`}
            aria-pressed={ativo}
          >
            <span className="mode-label-full">{item.label}</span>
            <span className="mode-label-short">{item.short}</span>
          </button>
        );
      })}
    </div>
  );
}
