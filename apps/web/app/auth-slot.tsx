'use client';

import Link from 'next/link';
import { Show, SignOutButton, UserButton, useUser } from '@clerk/nextjs';
import { DEMO_EXTERNAL_ID } from '@pegafraude/core/acesso';
import { SIGN_IN_URL, SIGN_UP_URL } from '../lib/clerk-config';

/**
 * Header slot: "Entrar" and "Criar conta" when signed out, Clerk's user menu when signed in.
 * Client-side <Show> so the pages stay static (the server <Show> would read the session on every render).
 */
export function AuthSlot() {
  return (
    <div className="auth-slot">
      <Show when="signed-out">
        <Link href={SIGN_IN_URL}>Entrar</Link>
        <Link href={SIGN_UP_URL} className="auth-cta">
          Criar conta
        </Link>
      </Show>
      <Show when="signed-in">
        <ContaAtual />
      </Show>
    </div>
  );
}

/**
 * The shared demo user gets no account management ("Manage account" would let one evaluator delete
 * the account, add a password or MFA, or revoke the others' sessions): only a label and sign-out.
 */
function ContaAtual() {
  const { user } = useUser();
  if (user?.externalId === DEMO_EXTERNAL_ID) {
    return (
      <>
        <span className="muted">Analista demo</span>
        <SignOutButton redirectUrl="/">
          <button type="button">Sair do acesso demo</button>
        </SignOutButton>
      </>
    );
  }
  return <UserButton />;
}
