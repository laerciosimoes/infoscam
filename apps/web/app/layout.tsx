import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ClerkProvider } from '@clerk/nextjs';
import { ptBR } from '@clerk/localizations';
import { Radar, ShieldCheck } from 'lucide-react';
import { DEMO_ROLE_COOKIE, parsePapelDemo } from '@infoscam/core/acesso';
import { CLERK_CLIENT_ENABLED, CLERK_PROXIED, CLERK_PROXY_PATH, SIGN_IN_URL, SIGN_UP_URL } from '../lib/clerk-config';
import { AuthSlot } from './auth-slot';
import { ENTREGA, MODULOS, NAV, PROPOSITO } from './modulos';
import './globals.css';

export const metadata: Metadata = {
  title: 'InfoScam',
  description: `${PROPOSITO}. Confira se um link, CNPJ, Pix, carteira, código ou transação é oficial, contra um registro assinado.`,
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
              <span className="brand-name">InfoScam</span>
              <span className="brand-purpose">{PROPOSITO}</span>
            </span>
          </Link>
          <nav aria-label="Módulos do InfoScam">
            {NAV.map((id) => {
              const m = MODULOS[id];
              return (
                <span className="nav-group" key={id}>
                  <span className="nav-mod" aria-hidden="true">{m.curto}</span>
                  {m.links.map((l) => (
                    <Link key={l.href} href={l.href} aria-label={`${l.label} (${m.nome})`}>
                      {l.label}
                    </Link>
                  ))}
                </span>
              );
            })}
          </nav>
          <AuthSlot papelAtual={papelAtual} clerkEnabled={CLERK_CLIENT_ENABLED} />
        </div>
      </header>
      <main>{children}</main>
      <footer className="site no-print">
        <nav aria-label="Documentação e validação">
          <span>InfoScam · Verificação de canais e defesa antifraude</span>
          {ENTREGA.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
          <a href="https://github.com/laerciosimoes/pegafraude">Código</a>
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
