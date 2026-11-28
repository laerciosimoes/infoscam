import { CENARIOS, isCenario } from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { dispatch, getSentinel, guard } from '@/lib/sentinel/limiter';
import { publicView, shortHash } from '@/lib/sentinel/view';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 256;

export async function POST(request: Request) {
  const { blocked } = await guard(request, '/api/sentinel/simular');
  if (blocked) return blocked;

  let raw: string | null;
  try {
    raw = await readBodyCapped(request, MAX_BODY);
  } catch {
    return Response.json({ erro: 'não foi possível ler a requisição' }, { status: 400, headers: NO_STORE });
  }
  let cenario: unknown;
  try {
    cenario = raw ? (JSON.parse(raw) as { cenario?: unknown })?.cenario : undefined;
  } catch {
    cenario = undefined;
  }
  if (!isCenario(cenario)) {
    return Response.json({ erro: "cenário inválido: use 'forca_bruta', 'rajada' ou 'sondagem'" }, { status: 400, headers: NO_STORE });
  }

  const sentinel = getSentinel();
  // Simulated incidents never reach the alert webhook (dispatch skips them); panel only.
  const ocorrencias = CENARIOS[cenario](sentinel, new Date());
  dispatch(ocorrencias);

  const eventos = ocorrencias.flatMap((o) => (o.evento ? [{ ...o.evento, ipHash: shortHash(o.evento.ipHash) }] : []));
  const ids = new Set(ocorrencias.flatMap((o) => (o.incidente ? [o.incidente.id] : [])));
  const view = publicView(sentinel.snapshot());
  return Response.json(
    {
      cenario,
      simulado: true,
      eventosGerados: eventos,
      incidentes: view.incidentes.filter((i) => ids.has(i.id)),
      painel: view,
    },
    { headers: NO_STORE },
  );
}
