import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ClerkProvider } from '@clerk/nextjs';
import { ptBR } from '@clerk/localizations';
import { Radar, ShieldCheck } from 'lucide-react';
import { DEMO_ROLE_COOKIE, parsePapelDemo } from '@infoscam/core/acesso';
import { CLERK_CLIENT_ENABLED, CLERK_PROXIED, CLERK_PROXY_PATH, SIGN_IN_URL, SIGN_UP_URL } from '../lib/clerk-config';
import { AuthSlot } from './auth-slot';
import { ABAS_PRINCIPAIS, ENTREGA, PROPOSITO } from './modulos';
import './globals.css';

export const metadata: Metadata = {
  title: 'InfoScam · Sistema Imunológico Bidirecional Web2 ↔ Web3',
  description: `${PROPOSITO}. Manifesto Ed25519, tradutor pré-assinatura Web3 com a Lina, laboratório CVSS Antes/Depois e Circuit Breaker autônomo.`,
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
      <header className="site no-print">
        <div className="bar">
          <Link href="/" className="brand" aria-label="InfoScam, página inicial">
            <span className="brand-tile" aria-hidden="true">
              <ShieldCheck size={24} />
              <Radar size={16} className="radar" />
            </span>
            <span className="brand-text">
              <span className="brand-name">INFOSCAM</span>
              <span className="brand-purpose">{PROPOSITO}</span>
            </span>
          </Link>
          <nav className="tab-nav" aria-label="Abas principais do InfoScam">
            {ABAS_PRINCIPAIS.map((aba) => (
              <Link key={aba.href} href={aba.href} className="tab-pill" title={aba.sub}>
                <span className="tab-num" aria-hidden="true">{aba.num}</span>
                <span>{aba.label}</span>
              </Link>
            ))}
          </nav>
          <AuthSlot papelAtual={papelAtual} clerkEnabled={CLERK_CLIENT_ENABLED} />
        </div>
      </header>
      <main>{children}</main>
      <footer className="site no-print">
        <nav aria-label="Evidências e rotas técnicas">
          <span>InfoScam · Desafio D-10 · Zero dependência de LLM em runtime · Licenças MIT/Apache</span>
          {ENTREGA.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
          <a href="https://github.com/laerciosimoes/infoscam">GitHub</a>
        </nav>
      </footer>
    </>
  );

  return (
    <html lang="pt-BR">
      <body>
        {CLERK_CLIENT_ENABLED ? (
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
