import { getSignedRegistry } from '@/lib/registry';

export const dynamic = 'force-static';

/** Registry payload + signature. Clients must verify it with the pinned key themselves. */
export function GET() {
  return Response.json(getSignedRegistry(), {
    headers: { 'Cache-Control': 'public, max-age=60' },
  });
}
