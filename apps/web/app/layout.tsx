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
import { ABAS_PRINCIPAIS, ENTREGA, PROPOSITO } from './modulos';
import './globals.css';

export const metadata: Metadata = {
  title: 'InfoScam · Verificação Criptográfica Web2 e Pré-Assinatura Web3',
  description: `${PROPOSITO}. Manifesto assinado Ed25519, simulador pré-assinatura Web3 com a Lina, laboratório CVSS Antes/Depois e Circuit Breaker autônomo.`,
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
    <>
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      <HeaderBar papelAtual={papelAtual} />
      <main id="conteudo-principal">{children}</main>
      <footer className="site no-print">
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <BrandMark size={26} />
            <p className="muted footer-note">
              Desafio D-10 · Verificação determinística em tempo real, zero dependência de LLM em runtime e código sob
              licenças MIT / Apache-2.0.
            </p>
          </div>
          <nav className="footer-col" aria-label="Fluxos principais">
            <h2>Fluxos</h2>
            <ul>
              {ABAS_PRINCIPAIS.map((aba) => (
                <li key={aba.href}>
                  <Link href={aba.href}>{aba.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav className="footer-col" aria-label="Evidências e rotas técnicas">
            <h2>Evidências e auditoria</h2>
            <ul>
              {ENTREGA.map((l) => (
                <li key={l.href}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ))}
              <li>
                <a href="https://github.com/laerciosimoes/infoscam">Repositório GitHub</a>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </>
  );

  return (
    <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable}`}>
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
