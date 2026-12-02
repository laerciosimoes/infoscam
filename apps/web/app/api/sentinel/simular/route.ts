import { CENARIOS, isCenario } from '@pegafraude/core';
import { readBodyCapped } from '@/lib/body';
import { checkRoleAccess } from '@/lib/demo-role';
import { dispatchNow, getSentinel, guard } from '@/lib/sentinel/limiter';
import { publicView, shortHash } from '@/lib/sentinel/view';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 256;

export async function POST(request: Request) {
  const { ipHash, blocked } = await guard(request, '/api/sentinel/simular');
  if (blocked) return blocked;

  const { denied } = checkRoleAccess(request, 'sentinel', ipHash, '/api/sentinel/simular');
  if (denied) return denied;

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
  // Simulated incidents never reach the alert webhook; panel only. The shared-log write is awaited
  // so the next GET shows the incident whichever instance answers it.
  const ocorrencias = CENARIOS[cenario](sentinel, new Date());
  const shared = await dispatchNow(ocorrencias);

  const eventos = ocorrencias.flatMap((o) => (o.evento ? [{ ...o.evento, ipHash: shortHash(o.evento.ipHash) }] : []));
  // The local id, and the shared id it merged into (the first writer's id wins).
  const ids = new Set(ocorrencias.flatMap((o) => (o.incidente ? [o.incidente.id, shared?.get(o.incidente.id)?.incidente.id ?? o.incidente.id] : [])));
  const view = await publicView();
  const incidentes = view.incidentes.filter((i) => ids.has(i.id));
  // A local incident the view does not show (shared write failed or timed out): return it anyway.
  const shown = new Set(incidentes.map((i) => i.id));
  const locais = new Map(ocorrencias.flatMap((o) => (o.incidente ? [[o.incidente.id, o.incidente] as const] : [])));
  for (const [id, inc] of locais) {
    const sharedId = shared?.get(id)?.incidente.id;
    if (!shown.has(id) && !(sharedId && shown.has(sharedId))) incidentes.push({ ...inc, ipHash: shortHash(inc.ipHash) });
  }
  return Response.json(
    {
      cenario,
      simulado: true,
      eventosGerados: eventos,
      incidentes,
      painel: view,
    },
    { headers: NO_STORE },
  );
}
