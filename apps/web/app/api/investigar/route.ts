import {
  composeInvestigationText,
  createFixtureProvider,
  investigate,
  MAX_INVESTIGAR_BODY_BYTES,
  MSG_CORPO_GRANDE,
  parseInvestigacaoRequest,
  PINNED_MIN_VERSION,
  sentinelObservation,
} from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { checkRoleAccess } from '@/lib/demo-role';
import { getSignedRegistry } from '@/lib/registry';
import { getSessionSecret } from '@/lib/session';
import { guard, observe } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

/** Fictional-world facts (domain age, TLS, DMARC, Receita data). No external network calls. */
const provider = createFixtureProvider();

const ROTA = '/api/investigar';
const NO_STORE = { 'Cache-Control': 'no-store' };
const TOO_LARGE = () => Response.json({ erro: MSG_CORPO_GRANDE }, { status: 413, headers: NO_STORE });

/** POST /api/investigar: the analyst view (/investigacao). Same guard, caps and fail-closed body as /api/verificar. */
export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const { denied } = checkRoleAccess(request, 'investigacao', ipHash, ROTA);
  if (denied) return denied;

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_INVESTIGAR_BODY_BYTES) return TOO_LARGE();

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_INVESTIGAR_BODY_BYTES);
  } catch {
    return Response.json({ erro: 'não foi possível ler a requisição' }, { status: 400, headers: NO_STORE });
  }
  if (raw === null) return TOO_LARGE();

  const req = parseInvestigacaoRequest(raw);
  if (!req.ok) return Response.json({ erro: req.erro }, { status: req.status, headers: NO_STORE });

  try {
    const { resultado, analise } = await investigate(req.entrada, getSignedRegistry(), new Date(), provider, {
      sessionSecret: getSessionSecret(),
      minRegistryVersion: PINNED_MIN_VERSION,
    });
    const obs = sentinelObservation(analise);
    if (obs.tipo === 'registro_nao_confiavel') {
      console.error('[investigar] registry not trusted', analise.registro);
      observe((s, now) => s.registryUntrusted(ipHash, ROTA, obs.motivo, now));
    } else {
      // Sentinel sees only verdict counts; the composed text is used in memory for the probing check.
      const sample = composeInvestigationText(req.entrada);
      observe((s, now) => [
        ...s.observeVerification(ipHash, ROTA, { naoReconhecido: obs.naoReconhecido, sample }, now),
        ...s.observeCodeChecks(ipHash, ROTA, obs.codeFailures, now),
      ]);
    }
    // Neither the numeric score nor the signal weights are in `resultado`.
    return Response.json(resultado, { headers: NO_STORE });
  } catch (err) {
    // Fail-closed without leaking internals; never OFICIAL.
    console.error('[investigar] investigation error', err);
    return Response.json(
      {
        erro: 'não foi possível confirmar agora; não pague nada e procure o canal oficial',
        registro: { versao: null, assinatura_valida: false, dentro_da_validade: false },
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
