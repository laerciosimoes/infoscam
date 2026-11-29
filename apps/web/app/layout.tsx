import type { Metadata } from 'next';
import Link from 'next/link';
import { ENTREGA, MODULOS, NAV, PROPOSITO } from './modulos';
import './globals.css';

export const metadata: Metadata = {
  title: 'PegaFraude',
  description: `${PROPOSITO}. Confira se um link, CNPJ, Pix, carteira, código ou transação é oficial, contra um registro assinado.`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="site">
          <nav aria-label="Módulos do PegaFraude">
            <Link href="/" className="brand">PegaFraude</Link>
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
        </header>
        <main>{children}</main>
        <footer className="site">
          <nav aria-label="Entrega do Desafio 10">
            <span>PegaFraude · Hacklab GLINA, Desafio 10</span>
            {ENTREGA.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
            <a href="https://github.com/laerciosimoes/pegafraude">Código</a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
