- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Message-level verdict when a pasted message mixes OFICIAL and unknown items (warn on the whole message).
  evidence: "Mensagem de golpe" example shows a green OFICIAL CNPJ beside unknown link/Pix; belongs to risk engine + Lina.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Support Pix CPF/CNPJ keys and disambiguate 11-digit CPF from phone numbers.
  evidence: pixKeySchema only allows email/phone/evp; unformatted CPF is classified as phone.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Add web test setup covering /api/verificar (400, fail-closed 500, registry wiring) and client components.
  evidence: Only packages/core has tests; route contract verified by manual curl only.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Test sign-registry refusal paths and make it verify every entry normalizes and valid_until is in the future.
  evidence: Script guards are untested; malformed entries would silently never match.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: CI/startup warning before the committed registry expires (valid_until 2026-12-28).
  evidence: Tests pin NOW; production silently becomes NAO_FOI_POSSIVEL_CONFIRMAR after expiry.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Add CSP (frame-ancestors), HSTS and Permissions-Policy headers.
  evidence: next.config.ts sets only nosniff, referrer and X-Frame-Options.
- source_spec: `_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md`
  summary: Complete the AI-use declaration in README before submission.
  evidence: Section is a placeholder; edital 9.2 (vii) requires it.
- source_spec: `_bmad-output/implementation-artifacts/spec-analisadores-risco.md`
  summary: Look up domain age/TLS/DMARC for Pix email key domains and dedupe repeated lookups per request.
  evidence: Only links and CNPJs are looked up; suporte@aurora-resgate.example (9 days old) never gets domain signals.
- source_spec: `_bmad-output/implementation-artifacts/spec-analisadores-risco.md`
  summary: Move fixture world data into @pegafraude/core or inject it from apps/web.
  evidence: providers/fixture.ts imports ../../../../fixtures/world, coupling the package to the repo root.
- source_spec: `_bmad-output/implementation-artifacts/spec-analisadores-risco.md`
  summary: Test the MAX_LOOKUPS cap.
  evidence: No test exercises the per-request lookup cap.
- source_spec: `_bmad-output/implementation-artifacts/spec-decodificador-carteira.md`
  summary: Decode Seaport OrderComponents (NFT marketplace listing signatures used by drainers).
  evidence: Falls to "desconhecida" (atenção); README states the gap.
- source_spec: `_bmad-output/implementation-artifacts/spec-sentinel-marca.md`
  summary: Smoke test against `next start` asserting security headers and that client components hydrate under the CSP.
  evidence: No test checks headers; a stricter CSP would blank client pages with green CI.
- source_spec: `_bmad-output/implementation-artifacts/spec-entrega-sentinel-compartilhado.md`
  summary: Contract test of the Upstash shared-log adapter (Lua scripts, reply prefixes) and of the `publicView` read fallback.
  evidence: Only a TypeScript fake backend is tested; a wrong head/total in the Lua would pass CI and show `cadeiaValida: false` in production.
- source_spec: `_bmad-output/implementation-artifacts/spec-entrega-sentinel-compartilhado.md`
  summary: Keep simulated Sentinel events and incidents in their own shared ring so simulations cannot evict real evidence.
  evidence: Simulations write into the same 500-event / 50-incident shared store; repeated runs flush real attack evidence for every instance.
- source_spec: `_bmad-output/implementation-artifacts/spec-entrega-sentinel-compartilhado.md`
  summary: Count events dropped after the append retries and show it next to the chain status.
  evidence: A dropped batch leaves a gap while the chain still reads "íntegra"; it happens under heavy concurrency, i.e. during attacks.
- source_spec: `_bmad-output/implementation-artifacts/spec-investigacao-tema.md`
  summary: Reuse analyzeInput's lookups (or share its time budget and MAX_LOOKUPS) in investigate() before wiring a real provider.
  evidence: investigate() makes up to 3 extra provider calls, each with a fresh 3 s timeout; harmless with fixtures, slow with RDAP/BrasilAPI.
- source_spec: `_bmad-output/implementation-artifacts/spec-investigacao-tema.md`
  summary: Route-level tests for /api/investigar (413, unreadable body, fail-closed 500, Sentinel observe) once apps/web has a test harness.
  evidence: Only core logic is tested; the route wiring is verified manually.
- source_spec: `_bmad-output/implementation-artifacts/spec-contas-clerk.md`
  summary: Route tests for GET /api/demo (303 Location format, safe redirect_url wiring, 503 body without Clerk detail, externalId lookup/creation fallback).
  evidence: Only destinoSeguro is unit-tested; the route is checked by the post-deploy curl smoke test alone, and apps/web has no route test harness.
- source_spec: `_bmad-output/implementation-artifacts/spec-contas-clerk.md`
  summary: Make `pnpm carga` refuse to rewrite docs/carga.md when 401s dominate (no CARGA_COOKIE or an expired one).
  evidence: Since login, an anonymous run only exercises the proxy's 401 path yet still overwrites the committed Sentinel measurement and exits 0.
- source_spec: `_bmad-output/implementation-artifacts/spec-contas-clerk.md`
  summary: Clerk development-instance limits (user cap, instance sign-in settings) can make demo creation return 503; consider a production Clerk instance on a team-owned domain.
  evidence: Unverified until the first production call to /api/demo; open sign-up shares the dev instance's user cap with the demo user.
