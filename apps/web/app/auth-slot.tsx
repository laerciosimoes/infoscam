'use client';

import Link from 'next/link';
import { PAPEIS_DEMO, ROTULO_PAPEL, type PapelDemo } from '@pegafraude/core/acesso';

interface Props {
  papelAtual: PapelDemo;
  clerkEnabled?: boolean;
}

/**
 * Header role selector: lets evaluators switch instantly between Investidor, Assessor and
 * Analista SOC in 1 click without creating accounts or external logins (Edital 9.2-A(d)).
 */
export function AuthSlot({ papelAtual, clerkEnabled = false }: Props) {
  return (
    <div className="auth-slot" aria-label="Perfil de demonstração">
      <span className="muted" style={{ fontSize: '0.8rem' }}>
        Perfil demo:
      </span>
      <span className="row" style={{ gap: 6 }}>
        {PAPEIS_DEMO.map((p) => {
          const ativo = p === papelAtual;
          return (
            <a
              key={p}
              href={`/api/demo?papel=${p}`}
              rel="nofollow"
              className={ativo ? 'auth-cta' : undefined}
              aria-current={ativo ? 'true' : undefined}
              style={!ativo ? { fontSize: '0.82rem', padding: '3px 8px', border: '1px solid var(--border)', borderRadius: 'var(--radius)' } : { fontSize: '0.82rem' }}
            >
              {ROTULO_PAPEL[p]}
            </a>
          );
        })}
      </span>
      {clerkEnabled && (
        <Link href="/entrar" style={{ fontSize: '0.82rem' }}>
          Conta Clerk
        </Link>
      )}
    </div>
  );
}
