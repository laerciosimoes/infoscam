import type { Risco } from '@infoscam/core';

/** Lina assistant poses served locally from apps/web/public/lina (240x360). */
export type Pose = 'alerta' | 'pensando' | 'comemorando' | 'ola' | 'explicando';

const BY_RISK: Record<Risco, Pose> = { perigo: 'alerta', atencao: 'pensando', baixo: 'comemorando' };

const ALT: Record<Pose, string> = {
  alerta: 'Lina, assistente de segurança do InfoScam, em alerta',
  pensando: 'Lina, assistente de segurança do InfoScam, pensativa',
  comemorando: 'Lina, assistente de segurança do InfoScam, comemorando',
  ola: 'Lina, assistente de segurança do InfoScam, acenando',
  explicando: 'Lina, assistente de segurança do InfoScam, explicando',
};

export function LinaPose({ risco, pose }: { risco?: Risco; pose?: Pose }) {
  const p = pose ?? (risco ? BY_RISK[risco] : 'explicando');
  // Plain <img>: images.unoptimized stays on and the files are already sized.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="lina-pose" src={`/lina/lina-${p}.png`} alt={ALT[p]} width={96} height={144} />;
}
