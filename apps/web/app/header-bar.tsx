'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuthSlot } from './auth-slot';
import { BrandMark } from './brand-mark';
import { ABAS_PRINCIPAIS } from './modulos';

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/verificar') {
    return pathname === '/' || pathname === '/verificar' || pathname.startsWith('/verificar/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function HeaderBar() {
  const pathname = usePathname() ?? '/';

  return (
    <header className="site no-print">
      <div className="wrap header-bar">
        <div className="header-top-row">
          <Link href="/" className="brand" aria-label="InfoScam, página inicial">
            <BrandMark size={28} />
          </Link>

          <nav className="primary-nav" aria-label="Percursos principais">
            {ABAS_PRINCIPAIS.map((aba) => {
              const active = isTabActive(pathname, aba.href);
              return (
                <Link
                  key={aba.href}
                  href={aba.href}
                  className={`nav-link${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  title={aba.sub}
                >
                  {aba.label}
                </Link>
              );
            })}
          </nav>

          <div className="header-actions">
            <AuthSlot />
          </div>
        </div>

        <nav className="mobile-tabs-2x2" aria-label="Percursos no celular">
          {ABAS_PRINCIPAIS.map((aba) => {
            const active = isTabActive(pathname, aba.href);
            return (
              <Link
                key={aba.href}
                href={aba.href}
                className={`mobile-tab-item${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {aba.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
