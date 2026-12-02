import { Zap } from 'lucide-react';
import type { PapelDemo } from '@pegafraude/core/acesso';

/**
 * One-click demo role launcher (Edital 9.2-A(d)): sets the demo role cookie and lands directly
 * in the chosen flow with zero setup or registration.
 */
export function DemoButton({
  destino,
  papel = 'analista',
  className = '',
  rotulo = 'Entrar como analista demo (1 clique)',
}: {
  destino?: string;
  papel?: PapelDemo;
  className?: string;
  rotulo?: string;
}) {
  const qs = new URLSearchParams({ papel });
  if (destino) qs.set('redirect_url', destino);
  return (
    <a href={`/api/demo?${qs.toString()}`} className={`button-link primary landing-cta ${className}`.trim()} rel="nofollow">
      <Zap size={16} aria-hidden="true" />
      {rotulo}
    </a>
  );
}
