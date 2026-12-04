'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Shield } from 'lucide-react';
import { AuthSlot } from './auth-slot';
import { BrandMark } from './brand-mark';
import { AREA_TABS } from './modulos';
import { useViewMode } from './view-mode';

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/verificar') {
    return pathname === '/' || pathname === '/verificar' || pathname.startsWith('/verificar/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function tourStepForPath(pathname: string): {
  step: number;
  label: string;
  nextHref: string;
  nextLabel: string;
} {
  if (pathname === '/carteira') {
    return {
      step: 2,
      label: 'Simular assinatura',
      nextHref: '/laboratorio',
      nextLabel: 'Continuar a demonstração',
    };
  }
  if (pathname === '/laboratorio') {
    return {
      step: 3,
      label: 'Laboratório',
      nextHref: '/incidente?origem=laboratorio',
      nextLabel: 'Continuar a demonstração',
    };
  }
  if (pathname === '/incidente') {
    return {
      step: 4,
      label: 'Resposta a incidentes',
      nextHref: '/verificar?q=IS-482913',
      nextLabel: 'Continuar a demonstração',
    };
  }
  return {
    step: 1,
    label: 'Verificar mensagem',
    nextHref: '/carteira',
    nextLabel: 'Continuar a demonstração',
  };
}

export function HeaderBar() {
  const pathname = usePathname() ?? '/';
  const { area, demoTourActive, stopDemoTour } = useViewMode();
  const activeTabs = AREA_TABS[area];
  const tour = tourStepForPath(pathname);

  return (
    <header className="site no-print">
      <div className="wrap header-bar">
        <div className="header-top-row">
          <Link href="/" className="brand" aria-label="InfoScam, página inicial">
            <BrandMark size={28} />
          </Link>

          <nav className="primary-nav" aria-label={area === 'equipe' ? 'Tarefas da equipe de segurança' : 'Tarefas do investidor'}>
            {activeTabs.map((aba) => {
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

        <nav className="mobile-tabs-1x2" aria-label={area === 'equipe' ? 'Tarefas da equipe no celular' : 'Tarefas do investidor no celular'}>
          {activeTabs.map((aba) => {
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

      {area === 'equipe' && (
        <div className="soc-banner" role="status">
          <div className="wrap soc-banner-inner">
            <span className="soc-banner-text">
              <Shield size={14} aria-hidden="true" />
              <span>
                <strong>Equipe de segurança</strong> · SOC e Engenharia (área de trabalho da demonstração)
              </span>
            </span>
          </div>
        </div>
      )}

      {demoTourActive && (
        <div className="demo-tour-bar" role="region" aria-label="Demonstração em 4 passos">
          <div className="wrap demo-tour-inner">
            <span className="demo-tour-status">
              <strong>Demonstração em 4 passos:</strong> Passo {tour.step}/4 · {tour.label}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <Link href={tour.nextHref} className="demo-tour-next">
                {tour.nextLabel} →
              </Link>
              <button type="button" className="demo-tour-close" onClick={stopDemoTour}>
                Encerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
