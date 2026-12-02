import {
  analyzeInput,
  createFixtureProvider,
  MAX_BODY_BYTES,
  MAX_INPUT_CHARS,
  parseVerifyRequest,
  PINNED_MIN_VERSION,
  publicAnalysis,
  sentinelObservation,
} from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { getSignedRegistry } from '@/lib/registry';
import { getSessionSecret } from '@/lib/session';
import { guard, observe } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

/** Fictional-world facts (domain age, TLS, DMARC, Receita data). Live providers come later. */
const provider = createFixtureProvider();

const TOO_LARGE = () =>
  Response.json({ erro: `a entrada pode ter no máximo ${MAX_INPUT_CHARS} caracteres` }, { status: 413 });

const ROTA = '/api/verificar';

export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return TOO_LARGE();

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_BODY_BYTES);
  } catch {
    return Response.json({ erro: 'não foi possível ler a requisição' }, { status: 400 });
  }
  if (raw === null) return TOO_LARGE();

  const req = parseVerifyRequest(raw);
  if (!req.ok) return Response.json({ erro: req.erro }, { status: 400 });

  try {
    const sessionSecret = getSessionSecret();
    const result = await analyzeInput(req.entrada, getSignedRegistry(), new Date(), provider, {
      sessionSecret,
      minRegistryVersion: PINNED_MIN_VERSION,
    });
    const obs = sentinelObservation(result);
    if (obs.tipo === 'registro_nao_confiavel') {
      console.error('[verificar] registry not trusted', result.registro);
      observe((s, now) => s.registryUntrusted(ipHash, ROTA, obs.motivo, now));
    } else {
      // Sentinel sees only verdict counts; the input is used in memory for the probing check.
      observe((s, now) => [
        ...s.observeVerification(ipHash, ROTA, { naoReconhecido: obs.naoReconhecido, sample: req.entrada }, now),
        ...s.observeCodeChecks(ipHash, ROTA, obs.codeFailures, now),
      ]);
    }
    // The numeric score never leaves the server.
    return Response.json(publicAnalysis(result), { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    // Fail-closed without leaking internals; never OFICIAL.
    console.error('[verificar] analysis error', err);
    return Response.json(
      {
        itens: [],
        registro: { versao: null, assinatura_valida: false, dentro_da_validade: false },
        mensagem: 'não foi possível confirmar agora; não pague nada e procure o canal oficial',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
