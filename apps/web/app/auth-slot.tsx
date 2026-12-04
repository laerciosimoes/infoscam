'use client';

import { useViewMode } from './view-mode';

const MODOS: { papel: 'investidor' | 'analista'; label: string; short: string }[] = [
  { papel: 'investidor', label: 'Investidor', short: 'Investidor' },
  { papel: 'analista', label: 'SOC e Engenharia', short: 'SOC / Eng.' },
];

/**
 * Vision switcher: preserves the current scenario and results immediately in React state
 * while syncing the demo role cookie for subsequent navigations.
 */
export function AuthSlot() {
  const { isSoc, setPapel } = useViewMode();

  return (
    <div className="mode-switch" role="group" aria-label="Visão da interface">
      {MODOS.map((m) => {
        const ativo = m.papel === 'analista' ? isSoc : !isSoc;
        return (
          <button
            key={m.papel}
            type="button"
            onClick={() => setPapel(m.papel)}
            className={`mode-switch-item${ativo ? ' is-active' : ''}`}
            aria-pressed={ativo}
          >
            <span className="mode-label-full">{m.label}</span>
            <span className="mode-label-short">{m.short}</span>
          </button>
        );
      })}
    </div>
  );
}
