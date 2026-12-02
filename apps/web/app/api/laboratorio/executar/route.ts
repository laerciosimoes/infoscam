import { runSecurityLabSuite } from '@pegafraude/security-lab';
import { guard } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

const ROTA = '/api/laboratorio/executar';
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Executes the isolated Aurora Ledger Bridge before/after regression suite in memory
 * (zero external traffic) and returns live results for /laboratorio.
 */
export async function POST(request: Request) {
  const { blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const report = runSecurityLabSuite(Date.now());
  return Response.json(report, { headers: NO_STORE });
}
