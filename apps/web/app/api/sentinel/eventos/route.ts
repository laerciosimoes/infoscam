import { checkRoleAccess } from '@/lib/demo-role';
import { guard } from '@/lib/sentinel/limiter';
import { publicView } from '@/lib/sentinel/view';

export const dynamic = 'force-dynamic';

const ROTA = '/api/sentinel/eventos';

/**
 * GET → masked events (newest first), incidents, chain status and active limits. Read-only.
 * Open in demo mode; with RBAC enforcement only the `analista` (SOC) profile may read it.
 */
export async function GET(request: Request) {
  const { ipHash, blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const { denied } = checkRoleAccess(request, 'sentinel', ipHash, ROTA);
  if (denied) return denied;

  return Response.json(await publicView(), { headers: { 'Cache-Control': 'no-store' } });
}
