import type { PublicAnalysis } from '../analyze';
import { MSG_TOO_MANY_CODES } from '../oracle';

/** What Sentinel learns from one /api/verificar answer: counts only, never the content. */
export type SentinelObservation =
  | { tipo: 'registro_nao_confiavel'; motivo: string }
  | { tipo: 'verificacao'; naoReconhecido: boolean; codeFailures: number };

/**
 * Maps a verification result to a Sentinel observation. Session codes that came back
 * NAO_RECONHECIDO count one failure each; codes refused as "too many in one request" count once
 * per request, so a single innocent paste can never reach the brute-force threshold alone.
 */
export function sentinelObservation(result: Pick<PublicAnalysis, 'itens' | 'registro'>): SentinelObservation {
  if (!result.registro.dentro_da_validade) {
    return { tipo: 'registro_nao_confiavel', motivo: result.registro.assinatura_valida ? 'fora da validade' : 'assinatura inválida' };
  }
  const codes = result.itens.filter((i) => i.tipo === 'codigo');
  const wrong = codes.filter((i) => i.veredito === 'NAO_RECONHECIDO').length;
  const tooMany = codes.some((i) => i.motivos.includes(MSG_TOO_MANY_CODES)) ? 1 : 0;
  return {
    tipo: 'verificacao',
    naoReconhecido: result.itens.some((i) => i.veredito === 'NAO_RECONHECIDO'),
    codeFailures: wrong + tooMany,
  };
}
