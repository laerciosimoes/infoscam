import type { Metadata } from 'next';
import { SignIn } from '@clerk/nextjs';
import { SIGN_IN_URL, SIGN_UP_URL } from '../../../lib/clerk-config';
import { DemoButton } from '../../demo-button';

export const metadata: Metadata = { title: 'PegaFraude · Entrar' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function EntrarPage({ searchParams }: Props) {
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  // While Clerk consumes a demo ticket (?__clerk_ticket=…) the button becomes a retry, in case the ticket expired or was used.
  const consumindoTicket = Boolean(um(sp.__clerk_ticket));
  // Passed through as-is; /api/demo keeps it only if it is a same-origin path.
  const destino = um(sp.redirect_url);
  return (
    <section className="auth-page" aria-labelledby="auth-h">
      <h1 id="auth-h">Entrar no PegaFraude</h1>
      {consumindoTicket ? (
        <>
          <p className="muted">Entrando com o acesso demo… Se não entrar em alguns segundos, o link expirou: gere outro.</p>
          <div className="auth-demo">
            <DemoButton destino={um(sp.redirect_url)} rotulo="Tentar de novo o acesso demo (1 clique)" />
          </div>
        </>
      ) : (
        <>
          <p className="muted">Avaliando o projeto? Use o acesso demo, sem senha. Ou entre com a sua conta; ainda não tem uma? Crie, é grátis.</p>
          <div className="auth-demo">
            <DemoButton destino={destino} />
          </div>
          <div className="landing-ou auth-ou" aria-hidden="true">ou com a sua conta</div>
        </>
      )}
      <div className="auth-widget">
        <SignIn path={SIGN_IN_URL} routing="path" signUpUrl={SIGN_UP_URL} />
      </div>
    </section>
  );
}
