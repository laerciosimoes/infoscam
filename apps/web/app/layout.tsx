import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ClerkProvider } from '@clerk/nextjs';
import { ptBR } from '@clerk/localizations';
import { DEMO_ROLE_COOKIE, parsePapelDemo } from '@infoscam/core/acesso';
import { CLERK_PROXIED, CLERK_PROXY_PATH, REQUIRE_LOGIN, SIGN_IN_URL, SIGN_UP_URL } from '../lib/clerk-config';
import { BrandMark } from './brand-mark';
import { HeaderBar } from './header-bar';
import { PROPOSITO } from './modulos';
import { ViewModeProvider } from './view-mode';
import './globals.css';

export const metadata: Metadata = {
  title: 'InfoScam · Verificação de canais e transações Web3',
  description: `${PROPOSITO}. Verificador de canais em registro Ed25519 com a Lina, simulador pré-assinatura Web3, laboratório Antes/Depois e resposta a incidentes.`,
};

const clerkAppearance = {
  variables: {
    colorBackground: 'var(--card)',
    colorForeground: 'var(--foreground)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorMuted: 'var(--muted)',
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorDanger: 'var(--destructive)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    colorNeutral: 'var(--foreground)',
    colorInput: 'var(--background)',
    colorInputForeground: 'var(--foreground)',
    colorBorder: 'var(--border)',
    colorRing: 'var(--primary)',
    colorShadow: 'rgb(0 0 0 / 0.5)',
    fontFamily: 'var(--font-sans)',
    borderRadius: 'var(--radius)',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const papelAtual = parsePapelDemo(cookieStore.get(DEMO_ROLE_COOKIE)?.value);

  const shell = (
    <ViewModeProvider initialPapel={papelAtual}>
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      <HeaderBar />
      <main id="conteudo-principal">{children}</main>
      <footer className="site no-print">
        <div className="wrap footer-compact">
          <div className="footer-compact-brand">
            <BrandMark size={24} />
            <div className="footer-compact-brand-stack">
              <span className="footer-credit" style={{ margin: 0 }}>
                Hacklab Glina · Desafio D-10
              </span>
              <span className="muted footer-compact-desc">
                Verificação de canais de investimento, simulação de assinaturas Web3 e resposta a incidentes.
              </span>
            </div>
          </div>
          <nav className="footer-compact-links" aria-label="Documentação e código">
            <Link href="/protocolo">Como funciona</Link>
            <Link href="/checklist">Documentação e evidências</Link>
            <a
              href="https://github.com/laerciosimoes/infoscam"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub ↗
            </a>
          </nav>
        </div>
      </footer>
    </ViewModeProvider>
  );

  return (
    <html
      lang="pt-BR"
      data-mode={papelAtual === 'analista' ? 'equipe' : 'investidor'}
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body>
        {REQUIRE_LOGIN ? (
          <ClerkProvider
            localization={ptBR}
            appearance={clerkAppearance}
            telemetry={false}
            signInUrl={SIGN_IN_URL}
            signUpUrl={SIGN_UP_URL}
            {...(CLERK_PROXIED ? { proxyUrl: CLERK_PROXY_PATH } : {})}
          >
            {shell}
          </ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
