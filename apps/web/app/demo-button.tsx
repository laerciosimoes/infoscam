import { Zap } from 'lucide-react';

/**
 * "Entrar como analista demo (1 clique)": built-in test access for the evaluators. A plain link
 * (no prefetch) to GET /api/demo, which signs the shared demo user in with a short-lived Clerk
 * sign-in token. `destino` is passed through and re-checked server-side (same-origin paths only).
 */
export function DemoButton({ destino, className = '', rotulo = 'Entrar como analista demo (1 clique)' }: { destino?: string; className?: string; rotulo?: string }) {
  const href = destino ? `/api/demo?${new URLSearchParams({ redirect_url: destino }).toString()}` : '/api/demo';
  return (
    <a href={href} className={`button-link primary landing-cta ${className}`.trim()} rel="nofollow">
      <Zap size={16} aria-hidden="true" />
      {rotulo}
    </a>
  );
}
