import { runSecurityLabSuite, runSingleLabScenario, type LabFindingSpec } from '@infoscam/security-lab';
import { z } from 'zod';
import { guard } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

const ROTA = '/api/laboratorio/executar';
const NO_STORE = { 'Cache-Control': 'no-store' };

const singleSchema = z.object({
  id: z.enum(['LAB-01', 'LAB-02', 'LAB-03', 'LAB-04', 'LAB-05', 'LAB-06']),
  modo: z.enum(['vulnerable', 'hardened']),
});

/**
 * Executes either a single finding scenario (`{ id, modo }`) or the complete
 * Aurora Ledger Bridge before/after regression suite in memory (zero external traffic).
 */
export async function POST(request: Request) {
  const { blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const raw = await request.text().catch(() => '');
  if (raw.trim()) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return Response.json({ erro: 'JSON inválido' }, { status: 400, headers: NO_STORE });
    }
    const single = singleSchema.safeParse(parsedJson);
    if (!single.success) {
      return Response.json({ erro: 'parâmetros de cenário inválidos' }, { status: 400, headers: NO_STORE });
    }
    const res = runSingleLabScenario(single.data.id as LabFindingSpec['id'], single.data.modo, Date.now());
    return Response.json(res, { headers: NO_STORE });
  }

  const report = runSecurityLabSuite(Date.now());
  return Response.json(report, { headers: NO_STORE });
}
