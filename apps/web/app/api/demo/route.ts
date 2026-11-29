import { auth, clerkClient } from '@clerk/nextjs/server';
import { DEMO_EXTERNAL_ID, destinoSeguro } from '@pegafraude/core/acesso';
import { guard } from '@/lib/sentinel/limiter';
import { SIGN_IN_URL } from '@/lib/clerk-config';

export const dynamic = 'force-dynamic';

/**
 * One-click demo access (public): GET /api/demo[?redirect_url=<same-origin path>].
 *
 * Finds the shared demo user by its fixed external ID (or creates it, with no password), mints a
 * Clerk sign-in token valid for 5 minutes and answers 303 to /entrar?__clerk_ticket=…, where the
 * <SignIn> component consumes the ticket and then goes to the return URL (default /investigacao;
 * anything that is not a same-origin path is dropped). No password exists anywhere.
 * Already signed in: straight to the return URL. Clerk failure: 503 JSON, nothing from Clerk leaks.
 */
const ROTA = '/api/demo';
const NO_STORE = { 'Cache-Control': 'no-store' };

/** `+clerk_test` is Clerk's test-address convention: no e-mail is ever sent to it. */
const DEMO_EMAIL = 'analista-demo+clerk_test@example.com';
const TICKET_TTL_S = 300;

const MSG_INDISPONIVEL = 'o acesso demo está indisponível agora; tente de novo em instantes ou crie sua conta em /criar-conta';

function redirect303(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location, ...NO_STORE } });
}

async function demoUserId(): Promise<string> {
  const clerk = await clerkClient();
  const porId = await clerk.users.getUserList({ externalId: [DEMO_EXTERNAL_ID], limit: 1 });
  if (porId.data[0]) return porId.data[0].id;
  try {
    const criado = await clerk.users.createUser({
      externalId: DEMO_EXTERNAL_ID,
      emailAddress: [DEMO_EMAIL],
      firstName: 'Analista',
      lastName: 'Demo',
      skipPasswordRequirement: true,
    });
    return criado.id;
  } catch (err) {
    // Lost a creation race: look it up by e-mail, but only accept our own user. Anyone can sign up
    // with this address through the open form; that account (password controlled by someone else) is never used.
    const porEmail = await clerk.users.getUserList({ emailAddress: [DEMO_EMAIL], limit: 1 });
    const achado = porEmail.data[0];
    if (achado && achado.externalId === DEMO_EXTERNAL_ID) return achado.id;
    throw err;
  }
}

export async function GET(request: Request) {
  const { blocked } = await guard(request, ROTA);
  if (blocked) return blocked;

  const url = new URL(request.url);
  const destino = destinoSeguro(url.searchParams.get('redirect_url'), url.origin);

  try {
    const { userId } = await auth();
    if (userId) return redirect303(destino);
    const id = await demoUserId();
    const clerk = await clerkClient();
    const { token } = await clerk.signInTokens.createSignInToken({ userId: id, expiresInSeconds: TICKET_TTL_S });
    const alvo = new URLSearchParams({ __clerk_ticket: token, redirect_url: destino });
    return redirect303(`${SIGN_IN_URL}?${alvo.toString()}`);
  } catch (err) {
    // Log only Clerk's status and error codes: never the request, the token or the key.
    const e = err as { status?: unknown; errors?: unknown } | null;
    const codigos = Array.isArray(e?.errors) ? (e.errors as ({ code?: string } | null)[]).map((x) => x?.code).filter(Boolean).join(',') : '';
    console.error('[demo] clerk failed', typeof e?.status === 'number' ? e.status : '?', codigos || (err instanceof Error ? err.name : 'erro'));
    return Response.json({ erro: MSG_INDISPONIVEL }, { status: 503, headers: NO_STORE });
  }
}
