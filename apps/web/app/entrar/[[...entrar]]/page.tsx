import type { Metadata } from 'next';
import { SignIn } from '@clerk/nextjs';
import { CLERK_CLIENT_ENABLED, SIGN_IN_URL, SIGN_UP_URL } from '../../../lib/clerk-config';
import { DemoButton } from '../../demo-button';

export const metadata: Metadata = { title: 'InfoScam · Entrar' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function EntrarPage({ searchParams }: Props) {
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const destino = um(sp.redirect_url);

  return (
    <section className="auth-page" aria-labelledby="auth-h">
      <h1 id="auth-h">Acesso rápido InfoScam</h1>
      <p className="muted">
        Avaliando o projeto? Escolha qualquer perfil de demonstração em 1 clique — sem senha, sem cadastro e sem instalar nada.
      </p>
      <div className="auth-demo" style={{ display: 'grid', gap: 10 }}>
        <DemoButton papel="analista" destino={destino} rotulo="Entrar como Analista SOC demo (1 clique)" />
        <DemoButton papel="investidor" destino="/verificar" rotulo="Entrar como Investidor demo (1 clique)" />
        <DemoButton papel="assessor" destino="/assessor" rotulo="Entrar como Assessor demo (1 clique)" />
      </div>
      {CLERK_CLIENT_ENABLED && (
        <>
          <div className="landing-ou auth-ou" aria-hidden="true">ou com sua conta Clerk</div>
          <div className="auth-widget">
            <SignIn path={SIGN_IN_URL} routing="path" signUpUrl={SIGN_UP_URL} />
          </div>
        </>
      )}
    </section>
  );
}
