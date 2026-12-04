'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import type { PapelDemo } from '@infoscam/core/acesso';

interface ViewModeValue {
  papel: PapelDemo;
  isSoc: boolean;
  setPapel: (next: 'investidor' | 'analista') => void;
}

const ViewModeContext = createContext<ViewModeValue>({
  papel: 'investidor',
  isSoc: false,
  setPapel: () => {},
});

/**
 * Keeps the active scenario intact when switching between Investidor and SOC / Engenharia,
 * syncs `html[data-mode]` for distinct visual theming, and persists the demo role cookie.
 */
export function ViewModeProvider({
  initialPapel,
  children,
}: {
  initialPapel: PapelDemo;
  children: React.ReactNode;
}) {
  const normalized: PapelDemo = initialPapel === 'analista' ? 'analista' : 'investidor';
  const [papel, setPapelState] = useState<PapelDemo>(normalized);

  useEffect(() => {
    document.documentElement.dataset.mode = papel === 'analista' ? 'soc' : 'investidor';
  }, [papel]);

  function setPapel(next: 'investidor' | 'analista') {
    if (next === papel) return;
    setPapelState(next);
    fetch(`/api/demo?papel=${encodeURIComponent(next)}`, {
      cache: 'no-store',
      redirect: 'manual',
    }).catch(() => {});
  }

  return (
    <ViewModeContext.Provider value={{ papel, isSoc: papel === 'analista', setPapel }}>
      {children}
    </ViewModeContext.Provider>
  );
}

export function useViewMode(): ViewModeValue {
  return useContext(ViewModeContext);
}
