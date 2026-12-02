/**
 * Gatekeeper:
 * - By default (open evaluation mode, Edital 9.2-A(d)), all demo pages and demo APIs run
 *   without login or external Clerk dependency.
 * - Unknown /api/* paths still fail closed with 401 JSON.
 * - When Clerk is configured AND INFOSCAM_REQUIRE_LOGIN=1, strict session enforcement applies.
 */
import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest } from 'next/server';
import { decisaoSemSessao, MSG_NAO_AUTENTICADO } from '@pegafraude/core/acesso';
import { CLERK_PROXIED, CLERK_PROXY_PATH, REQUIRE_LOGIN, SIGN_IN_URL, SIGN_UP_URL } from './lib/clerk-config';

function openDemoMiddleware(req: NextRequest) {
  const decisao = decisaoSemSessao(req.nextUrl.pathname, false);
  if (decisao === 'publica') return NextResponse.next();
  if (decisao === 'api401') {
    return NextResponse.json({ erro: MSG_NAO_AUTENTICADO }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.redirect(new URL('/entrar', req.url));
}

const strictClerkMiddleware = clerkMiddleware(
  async (auth, req) => {
    const decisao = decisaoSemSessao(req.nextUrl.pathname, true);
    if (decisao === 'publica') return;
    const { userId, redirectToSignIn } = await auth();
    if (userId) return;
    if (decisao === 'api401') {
      return NextResponse.json({ erro: MSG_NAO_AUTENTICADO }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    return redirectToSignIn();
  },
  {
    signInUrl: SIGN_IN_URL,
    signUpUrl: SIGN_UP_URL,
    frontendApiProxy: { enabled: CLERK_PROXIED, path: CLERK_PROXY_PATH },
  },
);

export default REQUIRE_LOGIN ? strictClerkMiddleware : openDemoMiddleware;

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/(.*)',
  ],
};
