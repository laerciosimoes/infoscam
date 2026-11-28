import type { Risco } from '@pegafraude/core';

/** Lina poses from the official Hacklab Glina participant kit (apps/web/public/lina, 240×360). */
export type Pose = 'alerta' | 'pensando' | 'comemorando' | 'ola' | 'explicando';

const BY_RISK: Record<Risco, Pose> = { perigo: 'alerta', atencao: 'pensando', baixo: 'comemorando' };

const ALT: Record<Pose, string> = {
  alerta: 'Lina, mascote da Glina, em alerta',
  pensando: 'Lina, mascote da Glina, pensativa',
  comemorando: 'Lina, mascote da Glina, comemorando',
  ola: 'Lina, mascote da Glina, acenando',
  explicando: 'Lina, mascote da Glina, explicando',
};

export function LinaPose({ risco, pose }: { risco?: Risco; pose?: Pose }) {
  const p = pose ?? (risco ? BY_RISK[risco] : 'explicando');
  // Plain <img>: images.unoptimized stays on and the files are already sized.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="lina-pose" src={`/lina/lina-${p}.png`} alt={ALT[p]} width={96} height={144} />;
}
