'use client';

import { usePathname } from 'next/navigation';
import type { PapelDemo } from '@infoscam/core/acesso';

interface Props {
  papelAtual: PapelDemo;
  onSelect?: () => void;
}

const MODOS: { papel: PapelDemo; label: string }[] = [
  { papel: 'investidor', label: 'Investidor' },
  { papel: 'analista', label: 'SOC / Eng.' },
];

/**
 * Compact header mode switcher: switches immediately between Investidor and SOC/Engenharia
 * in 1 click without leaving the active tab.
 */
export function AuthSlot({ papelAtual, onSelect }: Props) {
  const pathname = usePathname() || '/';
  const qsFor = (papel: PapelDemo) => {
    const p = new URLSearchParams({ papel });
    if (pathname.startsWith('/') && !pathname.startsWith('/api')) p.set('redirect_url', pathname);
    return `/api/demo?${p.toString()}`;
  };

  return (
    <div className="mode-switch" role="group" aria-label="Modo de visualização">
      {MODOS.map((m) => {
        const ativo = papelAtual === m.papel || (m.papel === 'investidor' && papelAtual === 'assessor');
        return (
          <a
            key={m.papel}
            href={qsFor(m.papel)}
            rel="nofollow"
            onClick={onSelect}
            className={`mode-switch-item${ativo ? ' is-active' : ''}`}
            aria-current={ativo ? 'true' : undefined}
          >
            {m.label}
          </a>
        );
      })}
    </div>
  );
}
