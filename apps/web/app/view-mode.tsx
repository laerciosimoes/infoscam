'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CircuitBreakerSnapshot, PublicAnalysis, PublicTxAssessment } from '@infoscam/core';
import type { PapelDemo } from '@infoscam/core/acesso';
import type { Area } from './modulos';

export type VerifierDraft = {
  entrada: string;
  selectedExtra: string;
  selectedExampleLabel: string | null;
  origemExemplo: 'aurora' | 'real' | null;
  simularRegistro?: 'expirado' | 'adulterado';
  result: (PublicAnalysis & { contingencia?: CircuitBreakerSnapshot }) | null;
  resultForEntrada: string | null;
  feito: { emIso: string; ms: number } | null;
};

export type WalletDraft = {
  selectedKey: string;
  selectedLabel: string;
  selectedResumo: string;
  selectedOrigem: 'aurora' | 'real';
  selectedBody: unknown;
  isManualEdited: boolean;
  mode: 'chamada' | 'assinatura';
  fonte: 'demo' | 'rede';
  carteira: string;
  rede: string;
  para: string;
  data: string;
  valor: string;
  typed: string;
  selectedSlug: string;
  result: PublicTxAssessment | null;
};

const EMPTY_VERIFIER_DRAFT: VerifierDraft = {
  entrada: '',
  selectedExtra: '',
  selectedExampleLabel: null,
  origemExemplo: null,
  simularRegistro: undefined,
  result: null,
  resultForEntrada: null,
  feito: null,
};

export function areaForPathname(pathname: string): Area | null {
  if (
    pathname === '/' ||
    pathname === '/verificar' ||
    pathname.startsWith('/verificar/') ||
    pathname === '/carteira' ||
    pathname.startsWith('/carteira/') ||
    pathname === '/oficial' ||
    pathname === '/comunicados' ||
    pathname === '/protocolo' ||
    pathname === '/assessor'
  ) {
    return 'investidor';
  }
  if (
    pathname === '/laboratorio' ||
    pathname.startsWith('/laboratorio/') ||
    pathname === '/incidente' ||
    pathname.startsWith('/incidente/') ||
    pathname === '/sentinel' ||
    pathname === '/investigacao'
  ) {
    return 'equipe';
  }
  return null;
}

function isPrimaryTaskRoute(pathname: string, area: Area): string | null {
  if (area === 'investidor') {
    if (pathname === '/' || pathname === '/verificar') return '/verificar';
    if (pathname === '/carteira') return '/carteira';
    return null;
  }
  if (pathname === '/laboratorio') return '/laboratorio';
  if (pathname === '/incidente') return '/incidente';
  return null;
}

export type DemoTourStage = 'off' | 'tour' | 'final_check' | 'completed';

interface ViewModeValue {
  area: Area;
  papel: PapelDemo;
  isSoc: boolean;
  switchArea: (next: Area) => void;
  setPapel: (next: 'investidor' | 'analista') => void;
  verifierDraft: VerifierDraft;
  setVerifierDraft: React.Dispatch<React.SetStateAction<VerifierDraft>>;
  walletDraft: WalletDraft | null;
  setWalletDraft: React.Dispatch<React.SetStateAction<WalletDraft | null>>;
  containmentEpoch: number;
  notifyContainmentChange: (channelCode: string) => void;
  demoTourStage: DemoTourStage;
  containmentActiveInSession: boolean;
  syncContainmentActive: (active: boolean) => void;
  completeDemoTour: () => void;
  demoTourActive: boolean;
  startDemoTour: () => void;
  stopDemoTour: () => void;
}

const ViewModeContext = createContext<ViewModeValue>({
  area: 'investidor',
  papel: 'investidor',
  isSoc: false,
  switchArea: () => {},
  setPapel: () => {},
  verifierDraft: EMPTY_VERIFIER_DRAFT,
  setVerifierDraft: () => {},
  walletDraft: null,
  setWalletDraft: () => {},
  containmentEpoch: 0,
  notifyContainmentChange: () => {},
  demoTourStage: 'off',
  containmentActiveInSession: false,
  syncContainmentActive: () => {},
  completeDemoTour: () => {},
  demoTourActive: false,
  startDemoTour: () => {},
  stopDemoTour: () => {},
});

/**
 * Route-driven work area provider (Investidor | Equipe de segurança):
 * - Direct links and Back/Forward navigation determine the active area automatically.
 * - Switching areas remembers the last task visited in each area (first switch to Equipe opens /laboratorio).
 * - Preserves in-memory form drafts and valid verdicts across switches without firing background queries.
 */
export function ViewModeProvider({
  initialPapel,
  children,
}: {
  initialPapel: PapelDemo;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? '/';
  const router = useRouter();

  const initialArea: Area = initialPapel === 'analista' ? 'equipe' : 'investidor';
  const [lastArea, setLastArea] = useState<Area>(areaForPathname(pathname) ?? initialArea);
  const [lastRouteByArea, setLastRouteByArea] = useState<Record<Area, string>>({
    investidor: pathname === '/carteira' ? '/carteira' : '/verificar',
    equipe: pathname === '/incidente' ? '/incidente' : '/laboratorio',
  });

  const [verifierDraft, setVerifierDraft] = useState<VerifierDraft>(EMPTY_VERIFIER_DRAFT);
  const [walletDraft, setWalletDraft] = useState<WalletDraft | null>(null);
  const [containmentEpoch, setContainmentEpoch] = useState(0);
  const [demoTourStage, setDemoTourStage] = useState<DemoTourStage>('off');
  const [containmentActiveInSession, setContainmentActiveInSession] = useState(false);
  const [containmentSimulatedDuringTour, setContainmentSimulatedDuringTour] = useState(false);
  const demoTourActive = demoTourStage !== 'off';

  const routeArea = areaForPathname(pathname);
  const area: Area = routeArea ?? lastArea;
  const isSoc = area === 'equipe';
  const papel: PapelDemo = isSoc ? 'analista' : 'investidor';

  // Keep lastArea and last visited primary task per area in sync with browser URL changes (direct, refresh, Back/Forward).
  useEffect(() => {
    const a = areaForPathname(pathname);
    if (!a) return;
    setLastArea(a);
    const taskRoute = isPrimaryTaskRoute(pathname, a);
    if (taskRoute) {
      setLastRouteByArea((prev) => (prev[a] === taskRoute ? prev : { ...prev, [a]: taskRoute }));
    }
  }, [pathname]);

  useEffect(() => {
    if (
      demoTourStage === 'tour' &&
      containmentSimulatedDuringTour &&
      (pathname === '/' || pathname === '/verificar')
    ) {
      setDemoTourStage('final_check');
    }
  }, [demoTourStage, containmentSimulatedDuringTour, pathname]);

  useEffect(() => {
    document.documentElement.dataset.mode = area;
  }, [area]);

  const syncCookie = useCallback((targetArea: Area) => {
    const nextPapel = targetArea === 'equipe' ? 'analista' : 'investidor';
    fetch(`/api/demo?papel=${encodeURIComponent(nextPapel)}`, {
      cache: 'no-store',
      redirect: 'manual',
    }).catch(() => {});
  }, []);

  const switchArea = useCallback(
    (nextArea: Area) => {
      if (nextArea === area && areaForPathname(pathname) === nextArea) return;
      setLastArea(nextArea);
      syncCookie(nextArea);
      router.push(lastRouteByArea[nextArea]);
    },
    [area, pathname, lastRouteByArea, router, syncCookie],
  );

  const setPapel = useCallback(
    (next: 'investidor' | 'analista') => {
      switchArea(next === 'analista' ? 'equipe' : 'investidor');
    },
    [switchArea],
  );

  const notifyContainmentChange = useCallback((channelCode: string) => {
    setContainmentEpoch((n) => n + 1);
    const needle = channelCode.trim().toUpperCase();
    setVerifierDraft((prev) => {
      const touchesChannel =
        !needle ||
        prev.entrada.toUpperCase().includes(needle) ||
        (prev.resultForEntrada?.toUpperCase().includes(needle) ?? false) ||
        Boolean(prev.result?.itens.some((i) => i.valor.toUpperCase() === needle));
      if (!touchesChannel || !prev.result) return prev;
      return { ...prev, result: null, resultForEntrada: null, feito: null };
    });
  }, []);

  const syncContainmentActive = useCallback(
    (active: boolean) => {
      setContainmentActiveInSession(active);
      if (active && demoTourStage === 'tour') {
        setContainmentSimulatedDuringTour(true);
      }
    },
    [demoTourStage],
  );

  const completeDemoTour = useCallback(() => {
    setDemoTourStage((prev) => (prev === 'final_check' ? 'completed' : prev));
  }, []);

  const startDemoTour = useCallback(() => {
    setDemoTourStage('tour');
    setContainmentSimulatedDuringTour(false);
    if (pathname !== '/' && pathname !== '/verificar') {
      setLastArea('investidor');
      syncCookie('investidor');
      router.push('/verificar');
    }
  }, [pathname, router, syncCookie]);

  const stopDemoTour = useCallback(() => {
    setDemoTourStage('off');
    setContainmentSimulatedDuringTour(false);
  }, []);

  return (
    <ViewModeContext.Provider
      value={{
        area,
        papel,
        isSoc,
        switchArea,
        setPapel,
        verifierDraft,
        setVerifierDraft,
        walletDraft,
        setWalletDraft,
        containmentEpoch,
        notifyContainmentChange,
        demoTourStage,
        containmentActiveInSession,
        syncContainmentActive,
        completeDemoTour,
        demoTourActive,
        startDemoTour,
        stopDemoTour,
      }}
    >
      <div className="app-shell" data-mode={area}>
        {children}
      </div>
    </ViewModeContext.Provider>
  );
}

export function useViewMode(): ViewModeValue {
  return useContext(ViewModeContext);
}
