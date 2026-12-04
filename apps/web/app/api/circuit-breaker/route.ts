import { z } from 'zod';
import { getCircuitBreaker } from '@/lib/circuit-breaker';
import { dispatchNow, getSentinel, guard } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

const ROTA = '/api/circuit-breaker';
const NO_STORE = { 'Cache-Control': 'no-store' };

const actionSchema = z.object({
  acao: z.enum(['disparar_ddos', 'restaurar']),
});

export async function GET(request: Request) {
  const { blocked } = await guard(request, ROTA);
  if (blocked) return blocked;
  return Response.json(getCircuitBreaker().snapshot(), { headers: NO_STORE });
}

export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  let parsedJson: unknown;
  try {
    parsedJson = await request.json();
  } catch {
    return Response.json({ erro: 'JSON inválido' }, { status: 400, headers: NO_STORE });
  }
  const parsed = actionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return Response.json({ erro: "ação inválida: use 'disparar_ddos' ou 'restaurar'" }, { status: 400, headers: NO_STORE });
  }

  const cb = getCircuitBreaker();
  const now = new Date();
  if (parsed.data.acao === 'restaurar') {
    return Response.json(cb.reset(), { headers: NO_STORE });
  }

  const snap = cb.triggerDdosBurst(ipHash, now, 60, 20);
  const ocorrencia = getSentinel().emit(
    {
      tipo: 'limite_excedido',
      rota: '/bridge/sync',
      ipHash,
      detalhe: 'Circuit Breaker acionado: rajada de 60 req (40× HTTP 429) + revogação automática de IS-482913',
      simulado: true,
    },
    now,
  );
  await dispatchNow([ocorrencia]);
  cb.setIncidenteId(ocorrencia.incidente?.id ?? 'CB-CONTINGENCIA');
  return Response.json(cb.snapshot(), { headers: NO_STORE });
}
