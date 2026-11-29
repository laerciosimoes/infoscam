import { guard } from '@/lib/sentinel/limiter';
import { publicView } from '@/lib/sentinel/view';

export const dynamic = 'force-dynamic';

/** GET → masked events (newest first), incidents, chain status and active limits. Public, read-only. */
export async function GET(request: Request) {
  const { blocked } = await guard(request, '/api/sentinel/eventos');
  if (blocked) return blocked;
  return Response.json(await publicView(), { headers: { 'Cache-Control': 'no-store' } });
}
