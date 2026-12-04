'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Terminal } from 'lucide-react';
import { AuthSlot } from './auth-slot';
import { BrandMark } from './brand-mark';
import { ABAS_PRINCIPAIS } from './modulos';
import { useViewMode } from './view-mode';

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/verificar') {
    return pathname === '/' || pathname === '/verificar' || pathname.startsWith('/verificar/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function HeaderBar() {
  const pathname = usePathname() ?? '/';
  const { isSoc, setPapel } = useViewMode();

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
                  <span className="tab-num" aria-hidden="true">{aba.num}</span>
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
                <span className="tab-num" aria-hidden="true">{aba.num}</span>
                {aba.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {isSoc && (
        <div className="soc-banner" role="status">
          <div className="wrap soc-banner-inner">
            <span className="soc-banner-text">
              <Terminal size={14} aria-hidden="true" />
              <span>
                <strong>Modo SOC e Engenharia ativo</strong> · Assinaturas Ed25519, ABI, CVSS e logs técnicos expandidos
              </span>
            </span>
            <button
              type="button"
              className="soc-banner-exit"
              onClick={() => setPapel('investidor')}
            >
              Voltar ao modo Investidor
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
