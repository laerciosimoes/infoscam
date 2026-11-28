import type { Ocorrencia, Sentinel } from './detector';

/** Synthetic source for every simulated event: never a real client, never a real bucket. */
export const SIM_IP = 'simulado';
const ROTA_SIM = '/api/verificar';

export type Cenario = 'forca_bruta' | 'rajada' | 'sondagem';

/**
 * Attack simulation: synthetic events (tagged simulado) injected straight into the detector.
 * No HTTP traffic is generated and the real rate-limit buckets are never touched.
 */
export const CENARIOS: Record<Cenario, (s: Sentinel, now: Date) => Ocorrencia[]> = {
  // Wrong session codes from one source, over two "requests".
  forca_bruta: (s, now) => [...s.observeCodeChecks(SIM_IP, ROTA_SIM, 3, now, true), ...s.observeCodeChecks(SIM_IP, ROTA_SIM, 3, now, true)],
  // 12 NÃO RECONHECIDO answers plus the limiter refusing the same source on three routes.
  rajada: (s, now) => [
    ...Array.from({ length: 12 }, () => s.observeVerification(SIM_IP, ROTA_SIM, { naoReconhecido: true, sample: '' }, now, true)).flat(),
    s.limitExceeded(SIM_IP, '/api/verificar', 'ip', 20, now, true),
    s.limitExceeded(SIM_IP, '/api/transacao/decodificar', 'ip', 20, now, true),
    s.limitExceeded(SIM_IP, '/api/sessao', 'ip', 10, now, true),
  ],
  // 16 distinct near-identical inputs, the shape of someone probing the risk threshold.
  sondagem: (s, now) =>
    Array.from({ length: 16 }, (_, i) =>
      s.observeVerification(SIM_IP, ROTA_SIM, { naoReconhecido: false, sample: `pague a taxa em https://aurora-resgate-${i}.com` }, now, true),
    ).flat(),
};

export function isCenario(x: unknown): x is Cenario {
  return typeof x === 'string' && Object.hasOwn(CENARIOS, x);
}
