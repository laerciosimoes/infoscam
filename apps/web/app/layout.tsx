import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import Link from 'next/link';
import { Radar, ShieldCheck } from 'lucide-react';
import { ENTREGA, MODULOS, NAV, PROPOSITO } from './modulos';
import './globals.css';

export const metadata: Metadata = {
  title: 'PegaFraude',
  description: `${PROPOSITO}. Confira se um link, CNPJ, Pix, carteira, código ou transação é oficial, contra um registro assinado.`,
};

// Self-hosted at build time by next/font (no request to Google from the browser). SIL OFL 1.1.
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-jetbrains', display: 'swap' });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <header className="site no-print">
          <div className="bar">
            <Link href="/" className="brand" aria-label="PegaFraude, página inicial">
              <span className="brand-tile" aria-hidden="true">
                <ShieldCheck size={24} />
                <Radar size={16} className="radar" />
              </span>
              <span className="brand-text">
                <span className="brand-name">PegaFraude</span>
                <span className="brand-purpose">{PROPOSITO}</span>
              </span>
            </Link>
            <nav aria-label="Módulos do PegaFraude">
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
          </div>
        </header>
        <main>{children}</main>
        <footer className="site no-print">
          <nav aria-label="Entrega do Desafio 10">
            <span>PegaFraude · Hacklab GLINA, Desafio 10</span>
            {ENTREGA.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
            <a href="https://github.com/laerciosimoes/pegafraude">Código</a>
            <span className="muted" style={{ flexBasis: '100%', marginRight: 0 }}>
              Identidade visual inspirada no protótipo infoscam do time.
            </span>
          </nav>
        </footer>
      </body>
    </html>
  );
}
