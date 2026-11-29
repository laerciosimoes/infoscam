import type { Metadata } from 'next';
import { SignUp } from '@clerk/nextjs';
import { SIGN_IN_URL, SIGN_UP_URL } from '../../../lib/clerk-config';

export const metadata: Metadata = { title: 'PegaFraude · Criar conta' };

export default function CriarContaPage() {
  return (
    <section className="auth-page" aria-labelledby="auth-h">
      <h1 id="auth-h">Criar conta no PegaFraude</h1>
      <p className="muted">O cadastro é aberto e gratuito. Todos os dados da demonstração são fictícios.</p>
      <div className="auth-widget">
        <SignUp path={SIGN_UP_URL} routing="path" signInUrl={SIGN_IN_URL} />
      </div>
    </section>
  );
}
