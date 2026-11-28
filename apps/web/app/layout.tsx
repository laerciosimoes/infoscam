import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'PegaFraude',
  description: 'Confira se um link, CNPJ, Pix, carteira ou código é oficial, contra um registro assinado.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="site">
          <nav>
            <Link href="/" className="brand">PegaFraude</Link>
            <Link href="/verificar">Verificar</Link>
            <Link href="/carteira">Antes de assinar</Link>
            <Link href="/protocolo">Protocolo</Link>
            <Link href="/comunicados">Comunicados</Link>
            <Link href="/assessor">App do assessor</Link>
            <Link href="/incidente">Incidente</Link>
            <Link href="/oficial">Registro oficial</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
