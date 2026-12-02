import { getSignedRegistry } from '@/lib/registry';

export const dynamic = 'force-dynamic';

/**
 * Serves the signed registry payload + signature with strict no-store headers so revocations
 * or key rotations never stay stale in browser/CDN caches (10-guia.md). Clients still verify
 * the Ed25519 signature and pinned minimum version locally.
 */
export function GET() {
  return Response.json(getSignedRegistry(), {
    headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' },
  });
}
