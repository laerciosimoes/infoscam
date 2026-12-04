'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PapelDemo } from '@infoscam/core/acesso';
import { AuthSlot } from './auth-slot';
import { BrandMark } from './brand-mark';
import { ABAS_PRINCIPAIS, ENTREGA } from './modulos';

const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function HeaderBar({ papelAtual }: { papelAtual: PapelDemo }) {
  const pathname = usePathname() ?? '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMobileOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <>
      <header className="site no-print">
        <div className="wrap header-bar">
          <Link href="/" className="brand" aria-label="InfoScam, página inicial">
            <BrandMark size={30} />
          </Link>

          <nav className="primary-nav" aria-label="Navegação principal">
            {ABAS_PRINCIPAIS.map((aba) => {
              const active = isCurrent(pathname, aba.href);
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
            <AuthSlot papelAtual={papelAtual} />
            <Link href="/verificar" className="btn-header-cta">
              Verificar canal
            </Link>
          </div>

          <button
            ref={triggerRef}
            type="button"
            className="mobile-menu-btn"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-sheet"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            <span>{mobileOpen ? 'Fechar' : 'Menu'}</span>
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div id="mobile-nav-sheet" className="mobile-sheet no-print" role="dialog" aria-label="Menu de navegação">
          <div className="wrap mobile-sheet-inner">
            <nav aria-label="Fluxos principais">
              <p className="sheet-label">Fluxos principais</p>
              <ul className="sheet-list">
                {ABAS_PRINCIPAIS.map((aba) => {
                  const active = isCurrent(pathname, aba.href);
                  return (
                    <li key={aba.href}>
                      <Link
                        href={aba.href}
                        className={`sheet-link${active ? ' is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMobileOpen(false)}
                      >
                        <span className="sheet-link-title">{aba.label}</span>
                        <span className="sheet-link-sub">{aba.sub}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="sheet-section">
              <p className="sheet-label">Modo de visualização</p>
              <AuthSlot papelAtual={papelAtual} onSelect={() => setMobileOpen(false)} />
            </div>

            <div className="sheet-section">
              <p className="sheet-label">Auditoria e referências</p>
              <ul className="sheet-sublist">
                {ENTREGA.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} onClick={() => setMobileOpen(false)}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
