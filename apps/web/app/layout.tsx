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
  description: `${PROPOSITO}. Verificador de canais em registro Ed25519 com a Lina, simulador pré-assinatura Web3, laboratório Antes/Depois e resposta em 30 min.`,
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

const FOOTER_GROUPS: { titulo: string; links: { href: string; label: string }[] }[] = [
  {
    titulo: 'Confiança e protocolo',
    links: [
      { href: '/oficial', label: 'Registro oficial' },
      { href: '/comunicados', label: 'Comunicados oficiais' },
      { href: '/protocolo', label: 'Protocolo (3 passos)' },
      { href: '/assessor', label: 'App do assessor' },
    ],
  },
  {
    titulo: 'Operação e monitoramento',
    links: [
      { href: '/investigacao', label: 'Investigação' },
      { href: '/sentinel', label: 'Monitoramento Sentinel' },
    ],
  },
  {
    titulo: 'Avaliação da banca',
    links: [
      { href: '/checklist', label: 'Matriz de controles' },
      { href: '/metricas', label: 'Métricas (81 casos)' },
    ],
  },
];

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
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <BrandMark size={26} />
            <p className="footer-credit">Hacklab Glina · Desafio D-10</p>
            <p className="muted footer-note">
              Verificação determinística em tempo real, zero dependência de LLM em runtime e código sob licenças
              permissivas MIT / Apache-2.0.
            </p>
            <p style={{ margin: '10px 0 0', fontSize: '0.85rem' }}>
              <a
                href="https://github.com/laerciosimoes/infoscam"
                target="_blank"
                rel="noopener noreferrer"
              >
                Repositório GitHub ↗
              </a>
            </p>
          </div>
          <nav className="footer-col" aria-label="Documentação e evidências">
            <h2>Documentação e evidências</h2>
            <div className="footer-groups">
              {FOOTER_GROUPS.map((g) => (
                <div className="footer-group" key={g.titulo}>
                  <p className="footer-group-title">{g.titulo}</p>
                  <ul>
                    {g.links.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href}>{l.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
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
