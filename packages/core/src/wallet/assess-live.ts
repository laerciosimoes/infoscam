import type { SignedRegistry } from '../registry/types';
import { assessTransaction, type AssessTxOptions, type TxAssessment } from './assess';
import type { TxInput } from './decode';
import { createRpcReader, loadLiveWorld, REDES, type ChainReader, type RedeReal } from './live-world';

export const MOTIVO_REDE_RECUSA = 'simulada na rede agora, esta transação seria recusada';

/**
 * Pre-sign check over the user's real wallet: reads its state from a public RPC (live-world.ts),
 * runs the same deterministic assessment, and adds the result of executing the call with eth_call.
 * A refusal by the chain is reported, never used to lower the risk.
 */
export async function assessTransactionLive(
  input: TxInput,
  rede: RedeReal,
  carteira: string,
  signedRegistry: SignedRegistry,
  now: Date,
  opts: AssessTxOptions & { reader?: ChainReader; rpcUrl?: string } = {},
): Promise<TxAssessment> {
  const reader = opts.reader ?? createRpcReader(rede, opts.rpcUrl);
  const { world, execucao } = await loadLiveWorld(input, rede, carteira, reader, now);
  const r = assessTransaction(input, signedRegistry, now, world, opts);
  if (!execucao) return r;
  if (execucao.ok) return { ...r, execucao: { recusada: false } };
  const motivo = `${MOTIVO_REDE_RECUSA} (${execucao.motivo})`;
  return { ...r, execucao: { recusada: true, motivo: execucao.motivo }, motivos: r.motivos.includes(motivo) ? r.motivos : [...r.motivos, motivo] };
}

export function redeNome(rede: RedeReal): string {
  return REDES[rede].nome;
}
