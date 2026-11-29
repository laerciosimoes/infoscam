---
title: 'Contas de usuário com Clerk: site inteiro exige login, com cadastro aberto e conta demo'
type: 'feature'
created: '2026-11-29'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'beb06ed59bad381230ea7dd3f06d350024e37272'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The site is fully open. The team wants access control: users create their own account and must be signed in to use PegaFraude.

**Approach:**
- **Provider:** Clerk is already provisioned through the Vercel Marketplace. Its env vars `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are set for Production, Preview and Development.
- **Protection:** a Next.js 16 `proxy.ts` protects every route except a small public allowlist.
- **Pages:** sign-in and sign-up pages in Portuguese, using the dark theme.
- **Evaluators:** the judges reach the app with a demo account (decided by the user: "Site inteiro", "Clerk", "Conta demo + cadastro").

## Boundaries & Constraints

**Always:**
- **Public allowlist:**
  - `/` (home landing);
  - `/entrar(.*)` and `/criar-conta(.*)` (the Clerk catch-all pages);
  - `/api/registro` (the signed registry is public data that the browser verifies itself);
  - Next internals and static assets.
- **Everything else requires a session:**
  - Pages without a session redirect to `/entrar` and return to the original URL after sign-in.
  - `/api/*` without a session returns JSON `{"erro":"..."}` with status 401. It never redirects and never returns 404.
- **Allowlist logic:** a pure function `isRotaPublica(pathname)` in `packages/core`, unit-tested. The proxy uses it.
- **Libraries:** `@clerk/nextjs` v7 (Core 3) plus the Clerk pt-BR localization and a dark appearance. All are MIT; declare them in the README licenses section and name Clerk as an external auth service.
- **API source of truth:** read the installed package docs and types before writing code. Use `<Show>` (Core 3), not `SignedIn`/`SignedOut`.
- **CSP:** keep it strict and extend it only with what Clerk needs (Clerk Frontend API, `img.clerk.com`, Cloudflare Turnstile `challenges.cloudflare.com`, `worker-src 'self' blob:`). Prefer the `frontendApiProxy` option so Clerk calls stay same-origin. Disable Clerk telemetry.
- **Header:**
  - signed out: "Entrar" and "Criar conta" links;
  - signed in: Clerk's user menu.
  - Mobile layout (640px) must not overflow.
- **Home:** the existing landing stays public. Its "Investigar um caso" and other CTAs still point to protected pages, and the proxy redirects to sign-in.
- **Demo account (renegotiated by the user on 2026-11-29: "implementa a conta demo como no Lovable"):**
  - A one-click "Entrar como analista demo (1 clique)" button, like the infoscam prototype's login card:
    - on the home landing card as the primary action;
    - on `/entrar` above the Clerk form.
  - **No password anywhere:** the button hits a public server route (`GET /api/demo`, added to `ROTAS_PUBLICAS`). The route:
    - finds the demo user by a fixed identifier, or creates it through Clerk's Backend API with no password;
    - mints a short-lived Clerk sign-in token (ticket, at most 5 minutes);
    - redirects (303) to `/entrar?__clerk_ticket=…`, with the return URL defaulting to `/investigacao`. A user-supplied return URL is honored only if it is a same-origin path; otherwise it is dropped.
    - Clerk consumes the ticket on `/entrar`. Verify the exact mechanism (URL param vs. `signIn` ticket strategy) in the installed `@clerk/nextjs` docs and types.
  - The route is rate-limited like the other APIs: a new `LIMITES` entry and the existing `guard()`. This is the only allowed touch of `packages/core/src/sentinel/events.ts`.
  - On Clerk failure it returns a fail-closed JSON 503 `{erro}` and never leaks the secret.
  - Remove `scripts/criar-conta-demo.ts` and the `criar-conta-demo` script; no demo password exists.
  - **The hackathon rule** is that the demo link must work with no install, login or account of the judge's own, with test access built in. Update every text that claims "sem login" (the `entrega-demo` checklist item, `docs/roteiro-video-3min.md`, the README) so it says the site has accounts plus a built-in one-click demo access.
- **Load test:** `scripts/carga.ts` accepts an optional `CARGA_COOKIE` env var and sends it as the `Cookie` header. Update `docs/carga.md` to explain that unauthenticated traffic now stops at the proxy with a 401, before Sentinel.
- **Checklist and README:**
  - Add a `feito` checklist item for access control linking to `/criar-conta`.
  - The README gets an "Acesso" section: open sign-up, the one-click demo access, the public routes.

**Never:**
- Commit secrets, a demo password, `.env*` files, or Clerk keys.
- Edit `.env.example`; the user's permission block stays in place.
- Create real Clerk users from the implementation session; the demo user is created lazily by `/api/demo` in production.
- Add a database, roles or admin panels.
- Change verdict logic, Sentinel, or the `/api/registro` payload.
- Use `export const runtime = 'edge'`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Public home | GET `/` without a session | 200 landing | N/A |
| Protected page | GET `/verificar?c=PF-C-2026-001` without a session | Redirect to `/entrar`, return URL preserved | N/A |
| Protected API | POST `/api/verificar` without a session | 401 JSON `{erro}` | No body parsing, no Sentinel event |
| Public API | GET `/api/registro` without a session | 200 signed registry | N/A |
| Signed in | Any page or API with a valid session | Same behavior as today | N/A |
| Path tricks | `/entrar-falso`, `/api/registro/x`, `/API/registro`, `//entrar`, `/%65ntrar` | `isRotaPublica` returns false | N/A |
| One-click demo | GET `/api/demo` without a session | 303 to `/entrar?__clerk_ticket=…`; after Clerk consumes it, user lands on `/investigacao` signed in | Clerk error gives 503 JSON, no secret in the body |
| Demo open redirect | GET `/api/demo?redirect_url=https://evil.example` or `//evil.example` | Return URL falls back to `/investigacao` | N/A |

</frozen-after-approval>

## Code Map

**Pages and APIs**
- `apps/web/app/layout.tsx` -- wrap `<body>` content in `ClerkProvider`; add the auth slot to `header.site .bar` after `nav`.
- `apps/web/app/page.tsx` -- home landing; stays public and unchanged.
- **Protected pages:** `assessor`, `carteira`, `checklist`, `comunicados`, `incidente`, `investigacao`, `metricas`, `oficial`, `protocolo`, `sentinel`, `verificar`.
- **Protected APIs:** `apps/web/app/api/{verificar,investigar,transacao/decodificar,sessao,sentinel/eventos,sentinel/simular}`.
- `apps/web/app/api/registro` -- the only public API.

**Config and styles**
- `apps/web/next.config.ts` -- the CSP array; extend it there.
- `apps/web/app/globals.css` -- the header styles (`header.site`); add auth-slot styles.

**Supporting files**
- `apps/web/app/checklist/checklist.ts` -- add the new item; its link-validation test lives in `packages/core/test`.
- `packages/core/src/index.ts` -- export the new `acesso` module, following the subpath-export pattern used for `investigate-limits`.
- `scripts/carga.ts`, `docs/carga.md` -- the load-test changes.
- Root `package.json` -- no demo script (removed by the 2026-11-29 amendment).

**Do not touch:** the Sentinel internals (`apps/web/lib/sentinel/*`), `packages/core/src/sentinel/*`, and the registry files.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/acesso.ts` + `packages/core/test/acesso.test.ts` -- `ROTAS_PUBLICAS` and `isRotaPublica`, with exact or prefix-segment matching and case-sensitive comparison; cover every matrix row -- single tested source for the proxy.
- [x] `apps/web/package.json` -- add `@clerk/nextjs` and the pt-BR localization package. Add the theme package only if the installed docs require it -- dependencies.
- [x] `apps/web/proxy.ts` -- `clerkMiddleware` with `frontendApiProxy`, `isRotaPublica`, a 401 JSON response for `/api/*`, and a redirect for pages; matcher per the Clerk docs -- gatekeeper.
- [x] `apps/web/app/entrar/[[...entrar]]/page.tsx`, `apps/web/app/criar-conta/[[...criar-conta]]/page.tsx` -- Clerk `<SignIn>` and `<SignUp>` with the URLs linked to each other, in the site layout -- account flow.
- [x] `apps/web/app/layout.tsx`, `apps/web/app/globals.css` -- `ClerkProvider` with pt-BR, dark appearance using our tokens, `telemetry={false}`; header auth slot -- UI.
- [x] `apps/web/next.config.ts` -- minimal CSP additions -- Clerk must load under the CSP.
- [x] `apps/web/app/api/demo/route.ts`, home card, `/entrar` page, `LIMITES`, `acesso.ts` -- one-click demo sign-in via Clerk sign-in token; pure helper for the safe return URL, unit-tested; delete `scripts/criar-conta-demo.ts` -- evaluator access (amended 2026-11-29).
- [x] `scripts/carga.ts`, `docs/carga.md` -- `CARGA_COOKIE` -- keep the load test usable.
- [x] `apps/web/app/checklist/checklist.ts`, `README.md` -- checklist item, "Acesso" section, licenses -- deliverable docs.

**Acceptance Criteria:**
- Given no Clerk keys in the local env, when `pnpm build` runs, then the outcome is documented in Implementation Notes: either it builds, or it fails with Clerk's missing-key error and the Verification section says to `vercel env pull` first.
- Given the production deploy, when an anonymous `curl` requests `/verificar`, then it gets a 3xx to `/entrar`. `/api/investigar` gives 401 JSON, and `/` and `/api/registro` give 200.
- Given a browser on `/criar-conta`, when the page loads, then the Clerk form renders in Portuguese with no CSP violations in the console.

## Design Notes

**Clerk instance:** Clerk production instances require a domain the team owns. `pegafraude.vercel.app` therefore runs the Marketplace development instance, which shows Clerk's "development mode" badge and has a user cap. This is acceptable for the hackathon; state it in the README.

## Verification

**Commands:**
- `npx pnpm@10.14.0 test` -- all pass, including the new `acesso` tests.
- `npx pnpm@10.14.0 typecheck` -- clean.
- `npx pnpm@10.14.0 build` -- succeeds when `apps/web/.env.local` has the Clerk keys (`vercel env pull apps/web/.env.local`).

**Manual checks:**
- After deploy: the anonymous `curl` matrix above; sign-up and sign-in in a browser, then `/investigacao` works while signed in.

## Implementation Notes

- **Build without Clerk keys:** `pnpm build` succeeds with no `apps/web/.env.local` (pages prerender; nothing calls Clerk at build time). At runtime, though, `clerkMiddleware` throws Clerk's missing-key error on every request, so `pnpm dev`/`pnpm start` need the keys: `vercel env pull apps/web/.env.local` first.
- **Frontend API proxy only on production keys:** Clerk supports proxying only for production instances. `apps/web/lib/clerk-config.ts` enables `frontendApiProxy` (`/__clerk`) and the provider's `proxyUrl` only when the publishable key is `pk_live_`. With the Marketplace development instance (`pk_test_`), the CSP names the instance's Frontend API host, decoded from the publishable key at build time.
- **Telemetry:** `telemetry={false}` on `ClerkProvider`; the server SDK reads only `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED`, which `next.config.ts` inlines as `'1'`.
- **Header slot:** a client `<Show>` (`app/auth-slot.tsx`) keeps the pages static. The server `<Show>` would call `auth()` on every render.
- **Checklist link test:** `resolvable()` in `packages/core/test/checklist.test.ts` now also accepts an optional catch-all route (`criar-conta/[[...criar-conta]]/page.tsx`).
- **Dev-instance handshake:** on a development instance, a browser's first document request (with `Sec-Fetch-Dest: document`) is first redirected to `<fapi>/v1/client/handshake` (`dev-browser-missing`). Clerk does this, and it applies to `/` too. Plain `curl` gets the 307 to `/entrar` directly.
- **Local check with a fake `pk_test_` key:** anonymous `/` 200, `/verificar?c=…` 307 to `/entrar?redirect_url=…`, `/api/verificar` and `/api/investigar` 401 `{erro}`, `/api/registro` 200, `/entrar` and `/criar-conta` 200, `/API/registro` and `/api/registro/x` 401, `/entrar-falso` 307.
- **One-click demo (2026-11-29 amendment):**
  - `GET /api/demo` finds the demo user by `externalId: 'pegafraude-analista-demo'`. If there is none, it creates the user with `skipPasswordRequirement` and the address `analista-demo+clerk_test@example.com` (Clerk's test convention). It then mints a 300 s sign-in token and answers 303 to `/entrar?__clerk_ticket=…&redirect_url=<safe path>`.
  - The ticket is consumed by the prebuilt `<SignIn>`: `__clerk_ticket` is in Clerk's recognized query params (`@clerk/shared/internal/clerk-js/queryParams`), and the strategy is `ticket`. A visitor who is already signed in goes straight to the return URL.
  - `destinoSeguro()` in `acesso.ts` accepts same-origin paths or same-origin absolute URLs, reduced to a path. It rejects other origins, `//`, backslashes, whitespace or control characters, `/api/*` and anything over 512 characters, and those all fall back to `/investigacao`.
  - `LIMITES['/api/demo']` is 10/min per IP.
  - Local smoke run with a fake key: Clerk answers `clerk_key_invalid`, so the route returns 503 `{erro}`, and the log shows only the status and error code. The 11th request in a minute gets 429.
  - The real ticket flow is unverified until a deploy with real keys.

## Spec Change Log

- 2026-11-29 — Human renegotiation (not a review loopback): user asked for the demo account "como no Lovable". Frozen block amended: one-click demo via public `GET /api/demo` and a Clerk sign-in token; the password script was removed; "sem login" texts were updated.

## Review Triage Log

Reviewers: Blind Hunter (BH), Edge Case Hunter (ECH), Verification Gap (VG). Pass 1.

| # | Src | Finding | Verdict | Route / evidence |
|---|-----|---------|---------|------------------|
| 1 | BH, ECH, VG | "Sem login" still at `page.tsx:20` and `investigacao/page.tsx:28`; the `LockOpen` icon implies no login | medium | patch. Both lines confirmed by reading the files. |
| 2 | VG, BH | Proxy 401/redirect/public decision is untested | medium | patch: a pure `decisaoSemSessao` in `acesso.ts`, with tests. |
| 3 | VG, BH | `frontendApiHost` untested; a silent '' drops Clerk from the CSP | medium | patch: unit test. |
| 4 | BH, ECH | A build without the key ships a CSP without the Clerk host | low | patch: build-time warning. Vercel has the key, but a misconfigured env would fail silently. |
| 5 | VG | `LIMITES['/api/demo']` porIp not pinned | low | patch: pinned together with #6. |
| 6 | BH | 10/min per IP can 429 judges sharing a NAT on the only access path | medium | patch: raise to 30/min and pin it. |
| 7 | ECH | `/entrar` with a dead ticket shows "Entrando…" forever, with no retry | medium | patch: keep the demo button visible. |
| 8 | ECH | `auth()` outside the try gives 500, not 503 | low | patch: direct move. |
| 9 | ECH | The catch's logging can throw on a non-array `errors` | low | patch: one-line guard. |
| 10 | ECH | The demo e-mail can be squatted through open sign-up (fixed verify code for `+clerk_test`); the fallback would sign judges into the squatter's account | medium | patch: accept the e-mail fallback only with a matching externalId. Ops: create the demo user right after deploy so the address is taken first. |
| 11 | ECH, BH | Shared demo user gets the full UserButton (delete account, MFA, revoke sessions) and can lock out other judges | medium | patch: demo user gets a sign-out button only. |
| 12 | BH, ECH | README and carga texts misstate `/api/demo` and the limiter | low | patch: text only. |
| 13 | BH | Video script never shows the 1-click access | low | patch: doc line. |
| 14 | VG, BH | `/api/demo` route behavior untested | medium | defer: no `apps/web` route harness (existing deferred item); covered by the post-deploy curl smoke test. |
| 15 | BH | Checklist says `feito` while the ticket flow is unverified | maybe-false | defer to the post-deploy check: production curl and a browser test before submission. |
| 16 | BH, ECH | Dev-instance user cap or instance settings (password-only, required username) could make demo creation return 503 | maybe-false | defer: settled by the first production call to `/api/demo`. |
| 17 | BH | GET `/api/demo` allows login CSRF into the shared demo account; scanners consume the limit | low | reject: harm is only being signed into a public demo account; the fix (POST + Origin check) adds surface. |
| 18 | BH | Deliverable pages (`/checklist`, `/metricas`) are behind login | false | reject: the intent says "Site inteiro" (user decision); the demo button gives judges one-click access. |
| 19 | BH | Spec Code Map and allowlist text contradict the amendment | low | reject: fix would edit this build's spec. |
| 20 | BH | Anonymous `pnpm carga` overwrites the committed report with a 401-only run | medium | defer: pre-existing script behavior. A guard against 401-dominated runs is a script change outside this story. |
| 21 | BH, ECH | `CARGA_COOKIE` expires mid-run, and the report wording hides 401s | low | reject: documented in `docs/carga.md`; rarely used dev path. |
| 22 | ECH | `CARGA_COOKIE` with a newline throws on every fetch | low | reject: user-supplied dev input, fails loudly. |
| 23 | ECH | E-mail-only demo user repeats createUser on every click | low | reject: after #10 the e-mail-only path throws; the normal path finds by externalId. |
| 24 | BH | 2–3 Clerk calls per click; no module cache | low | reject: negligible at evaluation scale. |
