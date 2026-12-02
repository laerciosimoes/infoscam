import {
  DEMO_EXTERNAL_ID,
  DEMO_ROLE_COOKIE,
  destinoSeguro,
  parsePapelDemo,
  type PapelDemo,
} from '@pegafraude/core/acesso';
import { CLERK_ENABLED, REQUIRE_LOGIN, SIGN_IN_URL } from '@/lib/clerk-config';
import { guard } from '@/lib/sentinel/limiter';

export const dynamic = 'force-dynamic';

/**
 * One-click demo access (public): GET /api/demo[?papel=investidor|assessor|analista&redirect_url=<same-origin path>].
 *
 * Works 100% locally without Clerk keys (sets a HttpOnly role cookie and redirects 303 to the
 * safe return target). When strict Clerk login is active (`REQUIRE_LOGIN`), mints a 5-minute
 * Clerk sign-in token for the shared demo user as well.
 */
const ROTA = '/api/demo';
const NO_STORE = { 'Cache-Control': 'no-store' };
const DEMO_EMAIL = 'analista-demo+clerk_test@example.com';
const TICKET_TTL_S = 300;
const MSG_INDISPONIVEL =
  'o acesso demo está indisponível agora; tente de novo em instantes ou navegue direto pelas abas da demo';

const DEFAULT_DEST_BY_ROLE: Record<PapelDemo, string> = {
  investidor: '/verificar',
  assessor: '/assessor',
  analista: '/investigacao',
};

function redirect303(location: string, papel: PapelDemo, secureCookie: boolean): Response {
  const cookieParts = [
    `${DEMO_ROLE_COOKIE}=${papel}`,
    'Path=/',
    'SameSite=Lax',
    'HttpOnly',
    'Max-Age=86400',
    ...(secureCookie ? ['Secure'] : []),
  ];
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      'Set-Cookie': cookieParts.join('; '),
      ...NO_STORE,
    },
  });
}

async function clerkDemoSignInUrl(destino: string): Promise<string | null> {
  const { auth, clerkClient } = await import('@clerk/nextjs/server');
  const { userId } = await auth();
  if (userId) return destino;
  const clerk = await clerkClient();
  let id: string | undefined;
  const porId = await clerk.users.getUserList({ externalId: [DEMO_EXTERNAL_ID], limit: 1 });
  id = porId.data[0]?.id;
  if (!id) {
    try {
      const criado = await clerk.users.createUser({
        externalId: DEMO_EXTERNAL_ID,
        emailAddress: [DEMO_EMAIL],
        firstName: 'Analista',
        lastName: 'Demo',
        skipPasswordRequirement: true,
      });
      id = criado.id;
    } catch (err) {
      const porEmail = await clerk.users.getUserList({ emailAddress: [DEMO_EMAIL], limit: 1 });
      const achado = porEmail.data[0];
      if (!achado || achado.externalId !== DEMO_EXTERNAL_ID) throw err;
      id = achado.id;
    }
  }
  const { token } = await clerk.signInTokens.createSignInToken({ userId: id, expiresInSeconds: TICKET_TTL_S });
  const alvo = new URLSearchParams({ __clerk_ticket: token, redirect_url: destino });
  return `${SIGN_IN_URL}?${alvo.toString()}`;
}

export async function GET(request: Request) {
  const { blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const url = new URL(request.url);
  const papelParam = url.searchParams.get('papel');
  const papel: PapelDemo = papelParam ? parsePapelDemo(papelParam) : 'analista';
  const defaultDest = DEFAULT_DEST_BY_ROLE[papel];
  const destino = destinoSeguro(url.searchParams.get('redirect_url'), url.origin, defaultDest);
  const secure = url.protocol === 'https:';

  if (!CLERK_ENABLED || !REQUIRE_LOGIN) {
    return redirect303(destino, papel, secure);
  }

  try {
    const location = (await clerkDemoSignInUrl(destino)) ?? destino;
    return redirect303(location, papel, secure);
  } catch (err) {
    const e = err as { status?: unknown; errors?: unknown } | null;
    const codigos = Array.isArray(e?.errors)
      ? (e.errors as ({ code?: string } | null)[]).map((x) => x?.code).filter(Boolean).join(',')
      : '';
    console.error('[demo] clerk failed', typeof e?.status === 'number' ? e.status : '?', codigos || (err instanceof Error ? err.name : 'erro'));
    return Response.json({ erro: MSG_INDISPONIVEL }, { status: 503, headers: NO_STORE });
  }
}
