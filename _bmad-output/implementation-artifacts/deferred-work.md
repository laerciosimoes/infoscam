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
