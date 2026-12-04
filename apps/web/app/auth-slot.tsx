'use client';

import { usePathname } from 'next/navigation';
import type { PapelDemo } from '@infoscam/core/acesso';

interface Props {
  papelAtual: PapelDemo;
  clerkEnabled?: boolean;
}

const MODOS: { papel: PapelDemo; label: string }[] = [
  { papel: 'investidor', label: 'Modo Investidor' },
  { papel: 'analista', label: 'Modo SOC / Eng.' },
];

/**
 * Header mode switcher: lets evaluators switch instantly between Investidor and SOC/Engenharia
 * in 1 click without login screens or leaving the current tab.
 */
export function AuthSlot({ papelAtual }: Props) {
  const pathname = usePathname() || '/';
  const qsFor = (papel: PapelDemo) => {
    const p = new URLSearchParams({ papel });
    if (pathname.startsWith('/') && !pathname.startsWith('/api')) p.set('redirect_url', pathname);
    return `/api/demo?${p.toString()}`;
  };

  return (
    <div className="auth-slot" aria-label="Modo de visualização">
      <span className="row" style={{ gap: 6 }}>
        {MODOS.map((m) => {
          const ativo = papelAtual === m.papel || (m.papel === 'investidor' && papelAtual === 'assessor');
          return (
            <a
              key={m.papel}
              href={qsFor(m.papel)}
              rel="nofollow"
              className={ativo ? 'auth-cta' : undefined}
              aria-current={ativo ? 'true' : undefined}
              style={
                !ativo
                  ? {
                      fontSize: '0.82rem',
                      padding: '4px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                    }
                  : { fontSize: '0.82rem' }
              }
            >
              {m.label}
            </a>
          );
        })}
      </span>
    </div>
  );
}
