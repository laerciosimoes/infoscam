'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface NavGroup {
  id: string;
  curto: string;
  papel: string;
  links: { href: string; label: string }[];
}

const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * Header navigation. Desktop: one disclosure dropdown per module (a module with a single page is a
 * plain link). Phones: a "Menu" button opens every module's pages as a list. Disclosure buttons, not
 * ARIA menus: these are ordinary links and keep normal Tab order. Escape, an outside click or a
 * navigation closes whatever is open.
 */
export function SiteNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname() ?? '/';
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(null);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open && !mobileOpen) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(null);
        setMobileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const trigger = open ? document.getElementById(`nav-btn-${open}`) : document.getElementById('nav-menu-btn');
      setOpen(null);
      setMobileOpen(false);
      trigger?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, mobileOpen]);

  return (
    <div className="site-nav" ref={rootRef}>
      <button
        type="button"
        id="nav-menu-btn"
        className="nav-menu-btn"
        aria-expanded={mobileOpen}
        aria-controls="site-nav-list"
        onClick={() => setMobileOpen((v) => !v)}
      >
        {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        Menu
      </button>
      <nav aria-label="Módulos do InfoScam" id="site-nav-list" className={mobileOpen ? 'is-open' : undefined}>
        <ul className="nav-list">
          {groups.map((g) => {
            const ativo = g.links.some((l) => isCurrent(pathname, l.href));
            if (g.links.length === 1) {
              const l = g.links[0]!;
              return (
                <li key={g.id} className="nav-item">
                  <span className="nav-mod-label" aria-hidden="true">{g.curto}</span>
                  <Link
                    href={l.href}
                    className={`nav-trigger${ativo ? ' is-active' : ''}`}
                    aria-current={ativo ? 'page' : undefined}
                    title={l.label}
                  >
                    <span className="nav-trigger-text">{g.curto}</span>
                    <span className="nav-mobile-text">{l.label}</span>
                  </Link>
                </li>
              );
            }
            const aberto = open === g.id;
            return (
              <li key={g.id} className="nav-item nav-dd">
                <span className="nav-mod-label" aria-hidden="true">{g.curto}</span>
                <button
                  type="button"
                  id={`nav-btn-${g.id}`}
                  className={`nav-trigger${ativo ? ' is-active' : ''}`}
                  aria-expanded={aberto}
                  aria-controls={`nav-panel-${g.id}`}
                  onClick={() => setOpen(aberto ? null : g.id)}
                >
                  {g.curto}
                  <ChevronDown size={14} aria-hidden="true" className="nav-chevron" />
                </button>
                <div id={`nav-panel-${g.id}`} className={`nav-panel${aberto ? ' is-open' : ''}`}>
                  <p className="nav-panel-papel">{g.papel}</p>
                  <ul>
                    {g.links.map((l) => {
                      const atual = isCurrent(pathname, l.href);
                      return (
                        <li key={l.href}>
                          <Link href={l.href} aria-current={atual ? 'page' : undefined} onClick={() => setOpen(null)}>
                            {l.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
