import type { Metadata } from 'next';
import { SignUp } from '@clerk/nextjs';
import { CLERK_CLIENT_ENABLED, SIGN_IN_URL, SIGN_UP_URL } from '../../../lib/clerk-config';
import { DemoButton } from '../../demo-button';

export const metadata: Metadata = { title: 'InfoScam · Criar conta' };

export default function CriarContaPage() {
  return (
    <section className="auth-page" aria-labelledby="auth-h">
      <h1 id="auth-h">Acesso à demonstração InfoScam</h1>
      <p className="muted">
        Para testar a solução, não é preciso criar conta: use os perfis de demonstração em 1 clique. Todos os dados são fictícios.
      </p>
      <div className="auth-demo" style={{ display: 'grid', gap: 10 }}>
        <DemoButton papel="investidor" destino="/verificar" rotulo="Testar como Investidor (1 clique)" />
        <DemoButton papel="analista" destino="/investigacao" rotulo="Testar como Analista SOC (1 clique)" />
      </div>
      {CLERK_CLIENT_ENABLED && (
        <div className="auth-widget" style={{ marginTop: 20 }}>
          <SignUp path={SIGN_UP_URL} routing="path" signInUrl={SIGN_IN_URL} />
        </div>
      )}
    </section>
  );
}
