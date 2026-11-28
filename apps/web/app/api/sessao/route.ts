import { ASSESSOR_ID, liveCodeFor, verifyRegistry } from '@pegafraude/core';
import { getSignedRegistry } from '@/lib/registry';
import { getSessionSecret } from '@/lib/session';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Demo of the assessor's official app: GET ?assessor=<id> → the live session code for now.
 * Only assessors listed in the verified signed registry get a code. No login (demo), no state.
 */
export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('assessor') ?? '';
  if (!ASSESSOR_ID.test(id)) return Response.json({ erro: 'informe um assessor válido' }, { status: 400, headers: NO_STORE });

  const now = new Date();
  const check = verifyRegistry(getSignedRegistry(), now);
  if (!check.ok || !check.payload) {
    console.error('[sessao] registry not trusted', check.reason);
    return Response.json({ erro: 'registro oficial não confirmado; nenhum código pode ser emitido agora' }, { status: 503, headers: NO_STORE });
  }
  const assessor = check.payload.assessores.find((a) => a.id === id);
  if (!assessor) return Response.json({ erro: 'assessor não consta no registro oficial' }, { status: 404, headers: NO_STORE });

  const secret = getSessionSecret();
  if (!secret) {
    return Response.json({ erro: 'o app do assessor está indisponível agora (segredo de sessão não configurado)' }, { status: 503, headers: NO_STORE });
  }

  const live = liveCodeFor(secret, assessor.id, now);
  return Response.json(
    {
      codigo: live.codigo,
      validoAte: live.validoAte.toISOString(),
      trocaEm: live.trocaEm.toISOString(),
      agora: now.toISOString(),
      assessor: { id: assessor.id, nome: assessor.nome, cargo: assessor.cargo },
    },
    { headers: NO_STORE },
  );
}
