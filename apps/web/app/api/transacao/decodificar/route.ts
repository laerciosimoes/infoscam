import {
  assessTransaction,
  MAX_TX_BODY_BYTES,
  MSG_BODY_TOO_LARGE,
  parseTxRequest,
  PINNED_MIN_VERSION,
  publicTxAssessment,
  TxInputError,
} from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { getSignedRegistry } from '@/lib/registry';
import { guard, observe } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

/**
 * Pre-sign check: decodes a call ({rede, para, data, valor?}) or EIP-712 typed data ({typedData}),
 * simulates it on the fictional test wallet and returns function, parameters, contract,
 * before/after, risk band and Lina. No wallet, RPC or chain is ever touched.
 */

const NO_STORE = { 'Cache-Control': 'no-store' };
const TOO_LARGE = () => Response.json({ erro: MSG_BODY_TOO_LARGE }, { status: 413, headers: NO_STORE });

const ROTA = '/api/transacao/decodificar';

export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_TX_BODY_BYTES) return TOO_LARGE();

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_TX_BODY_BYTES);
  } catch {
    return Response.json({ erro: 'não foi possível ler a requisição' }, { status: 400, headers: NO_STORE });
  }
  if (raw === null) return TOO_LARGE();

  const req = parseTxRequest(raw);
  if (!req.ok) return Response.json({ erro: req.erro }, { status: 400, headers: NO_STORE });

  try {
    const result = assessTransaction(req.input, getSignedRegistry(), new Date(), undefined, {
      minRegistryVersion: PINNED_MIN_VERSION,
    });
    if (!result.registro.dentro_da_validade) {
      console.error('[transacao] registry not trusted', result.registro);
      const motivo = result.registro.assinatura_valida ? 'fora da validade' : 'assinatura inválida';
      observe((s, now) => s.registryUntrusted(ipHash, ROTA, motivo, now));
    }
    // The numeric score never leaves the server.
    return Response.json(publicTxAssessment(result), { headers: NO_STORE });
  } catch (err) {
    if (err instanceof TxInputError) return Response.json({ erro: err.message }, { status: 400, headers: NO_STORE });
    // Fail-closed without leaking internals; never "baixo".
    console.error('[transacao] assessment error', err);
    return Response.json(
      { erro: 'não foi possível analisar esta transação agora; não assine e confirme pelo canal oficial' },
      { status: 500, headers: NO_STORE },
    );
  }
}
