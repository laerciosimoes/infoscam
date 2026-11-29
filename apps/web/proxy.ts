/**
 * Gatekeeper: every route needs a Clerk session except the small public allowlist in
 * @pegafraude/core/acesso (home, sign-in/sign-up pages, the signed registry, static assets).
 *
 * - /api/* without a session: 401 JSON `{ erro }`, before the route runs (no body parsing, no
 *   Sentinel event). Never a redirect, never a 404.
 * - Pages without a session: redirect to /entrar, keeping the original URL as the return target.
 */
import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { decisaoSemSessao, MSG_NAO_AUTENTICADO } from '@pegafraude/core/acesso';
import { CLERK_PROXIED, CLERK_PROXY_PATH, SIGN_IN_URL, SIGN_UP_URL } from './lib/clerk-config';

export default clerkMiddleware(
  async (auth, req) => {
    const decisao = decisaoSemSessao(req.nextUrl.pathname);
    if (decisao === 'publica') return;
    const { userId, redirectToSignIn } = await auth();
    if (userId) return;
    if (decisao === 'api401') {
      return NextResponse.json({ erro: MSG_NAO_AUTENTICADO }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    // Default return target is the request's own URL (Clerk derives it from the forwarded headers).
    return redirectToSignIn();
  },
  {
    signInUrl: SIGN_IN_URL,
    signUpUrl: SIGN_UP_URL,
    frontendApiProxy: { enabled: CLERK_PROXIED, path: CLERK_PROXY_PATH },
  },
);

export const config = {
  // From the Clerk docs: skip Next internals and static files unless found in search params; always
  // run for API routes and for the Frontend API proxy path.
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/(.*)',
  ],
};
