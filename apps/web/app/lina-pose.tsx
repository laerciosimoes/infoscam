import type { Risco } from '@infoscam/core';

/**
 * Official Lina mascot poses from Hacklab Glina 2026 served locally from apps/web/public/lina.
 * Proportions preserved from the original transparent PNGs.
 */
export type Pose =
  | 'ola'
  | 'explicando'
  | 'pensando'
  | 'alerta'
  | 'comparando'
  | 'prancheta'
  | 'comemorando'
  | 'rosto'
  | 'bracos-cruzados'
  | 'cofrinho';

const BY_RISK: Record<Risco, Pose> = {
  perigo: 'alerta',
  atencao: 'pensando',
  baixo: 'explicando',
};

const DIMENSIONS: Record<Pose, { w: number; h: number }> = {
  ola: { w: 240, h: 360 },
  explicando: { w: 240, h: 360 },
  pensando: { w: 240, h: 360 },
  alerta: { w: 240, h: 360 },
  comparando: { w: 240, h: 360 },
  prancheta: { w: 240, h: 360 },
  comemorando: { w: 240, h: 360 },
  'bracos-cruzados': { w: 260, h: 360 },
  cofrinho: { w: 240, h: 360 },
  rosto: { w: 240, h: 240 },
};

const ALT: Record<Pose, string> = {
  ola: 'Lina, assistente do InfoScam, acenando',
  explicando: 'Lina, assistente do InfoScam, explicando',
  pensando: 'Lina, assistente do InfoScam, em análise',
  alerta: 'Lina, assistente do InfoScam, em alerta',
  comparando: 'Lina, assistente do InfoScam, comparando cenários',
  prancheta: 'Lina, assistente do InfoScam, com prancheta operacional',
  comemorando: 'Lina, assistente do InfoScam, confirmando correção',
  'bracos-cruzados': 'Lina, assistente do InfoScam, em revisão técnica',
  cofrinho: 'Lina, assistente do InfoScam, ilustrando proteção de saldo',
  rosto: 'Lina, assistente do InfoScam',
};

interface LinaPoseProps {
  risco?: Risco;
  pose?: Pose;
  /** Keep empty alt by default when adjacent text already conveys the message cleanly. */
  decorative?: boolean;
  /** On phones (<= 640px), swap tall full-body poses for the compact 1:1 face illustration (`lina-rosto.png`). */
  compactMobile?: boolean;
}

export function LinaPose({ risco, pose, decorative = true, compactMobile = true }: LinaPoseProps) {
  const p = pose ?? (risco ? BY_RISK[risco] : 'explicando');
  const dims = DIMENSIONS[p];
  const alt = decorative ? '' : ALT[p];
  const compactDims = DIMENSIONS.rosto;
  const showCompactSwap = compactMobile && p !== 'rosto';

  return (
    <span className="lina-pose-slot" aria-hidden={decorative ? 'true' : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={showCompactSwap ? 'lina-pose lina-pose-full' : 'lina-pose'}
        src={`/lina/lina-${p}.png`}
        alt={alt}
        width={dims.w}
        height={dims.h}
      />
      {showCompactSwap && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          className="lina-pose lina-pose-compact"
          src="/lina/lina-rosto.png"
          alt=""
          width={compactDims.w}
          height={compactDims.h}
        />
      )}
    </span>
  );
}
