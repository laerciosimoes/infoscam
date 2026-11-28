import {
  assessTransaction,
  MAX_TX_BODY_BYTES,
  MSG_BODY_TOO_LARGE,
  parseTxRequest,
  publicTxAssessment,
  TxInputError,
} from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { getSignedRegistry } from '@/lib/registry';

export const dynamic = 'force-dynamic';

/**
 * Pre-sign check: decodes a call ({rede, para, data, valor?}) or EIP-712 typed data ({typedData}),
 * simulates it on the fictional test wallet and returns function, parameters, contract,
 * before/after, risk band and Lina. No wallet, RPC or chain is ever touched.
 */

const NO_STORE = { 'Cache-Control': 'no-store' };
const TOO_LARGE = () => Response.json({ erro: MSG_BODY_TOO_LARGE }, { status: 413, headers: NO_STORE });

export async function POST(request: Request) {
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
    const result = assessTransaction(req.input, getSignedRegistry(), new Date());
    if (!result.registro.dentro_da_validade) console.error('[transacao] registry not trusted', result.registro);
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
