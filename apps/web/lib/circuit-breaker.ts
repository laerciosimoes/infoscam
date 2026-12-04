import { CircuitBreaker, CODIGO_CONTINGENCIA_PADRAO, type PublicAnalysis } from '@infoscam/core';

const g = globalThis as typeof globalThis & { __infoscamCircuitBreaker?: CircuitBreaker };

export function getCircuitBreaker(): CircuitBreaker {
  g.__infoscamCircuitBreaker ??= new CircuitBreaker();
  return g.__infoscamCircuitBreaker;
}

/**
 * Applies active Circuit Breaker contingency on top of a verified PublicAnalysis without mutating
 * the signed Ed25519 registry payload on disk.
 */
export function applyContingencyToAnalysis(analysis: PublicAnalysis): PublicAnalysis {
  const snap = getCircuitBreaker().snapshot();
  if (!snap.ativo || !snap.canalRevogado) return analysis;

  let hitRevoked = false;
  const itens = analysis.itens.map((item) => {
    if (item.tipo === 'codigo' && item.valor === CODIGO_CONTINGENCIA_PADRAO) {
      hitRevoked = true;
      return {
        ...item,
        veredito: 'NAO_RECONHECIDO' as const,
        revogado: true as const,
        risco: 'perigo' as const,
        motivos: [
          'REVOGADO AUTOMATICAMENTE PELO CIRCUIT BREAKER: credencial suspensa preventivamente durante ataque ao backend',
        ],
      };
    }
    return item;
  });

  if (!hitRevoked) return analysis;
  return {
    ...analysis,
    itens,
    geral: {
      risco: 'perigo',
      lina: `Alerta de contingência: este código de sessão (${CODIGO_CONTINGENCIA_PADRAO}) foi revogado preventivamente pelo Circuit Breaker após anomalia no backend. Não continue e confirme pelo canal oficial.`,
      motivos: [
        ...new Set([
          ...analysis.geral.motivos,
          `Modo de Contingência ativo: ${CODIGO_CONTINGENCIA_PADRAO} suspenso pelo Circuit Breaker`,
        ]),
      ],
    },
  };
}
