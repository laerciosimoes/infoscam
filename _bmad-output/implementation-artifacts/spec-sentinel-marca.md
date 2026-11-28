---
title: 'PegaFraude Sentinel (rate limit, suspicious-activity log, incident alert, load test) and module branding (3 momentos)'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'bd7a4249ac11134bcec92bb68644e0180f7966f1'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/docs/arquitetura-inicial.html'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-protocolo-roteiro.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** D-10 requires the system to resist attacks: rate limiting against overload, logging of suspicious attempts, incident alerts, and a load test on our own copy. Today the public APIs have no limits, nothing records probing or brute force, and nothing raises an alert. The team's strategy deck also frames the product as five modules across three moments. The site does not show that structure.

**Approach:**
- **PegaFraude Sentinel** adds:
  - a rate limiter on every public API, with a pluggable store (Upstash Redis when configured, in-memory otherwise);
  - a hash-chained, PII-masked event log;
  - a detector that turns suspicious patterns into incidents, with an alert sent to an optional webhook;
  - a `/sentinel` page that shows recent events and incidents and offers a safe attack simulation;
  - a load-test script that only targets localhost or the team's own deployment;
  - baseline security headers.
- **Branding:** the home page, nav, page titles and README are reorganized as PegaFraude Trust / Shield / Guardian / SafeSign / Sentinel under "Antes de confiar · Antes de autorizar · Antes de registrar". Purpose line: "Transformar a confiança digital em algo verificável".

## Boundaries & Constraints

**Always:**
- **Limits:**
  - per IP: `/api/verificar` 20/min, `/api/transacao/decodificar` 20/min, `/api/sessao` 10/min;
  - global per route: 600/min;
  - a 429 response comes with a Portuguese message and `Retry-After`.
  - IP comes from `x-forwarded-for` (first hop) or `x-real-ip`. Fallback is "desconhecido", which shares one bucket.
- **Availability vs. verdicts:** the limiter fails open if the store errors (it logs `limiter_indisponivel`), so the site stays up. Verdicts stay fail-closed, as before.
- **Events:** `{ts, tipo, rota, ipHash, detalhe, prevHash, hash}`, with `ipHash` = HMAC-SHA256 under the existing session secret or a dedicated salt (never the raw IP). Never store the raw input text. CPF, CNPJ and e-mail values are masked. Kept as a bounded ring buffer (last 500).
- **Event types:**
  - `limite_excedido`
  - `rajada_nao_reconhecido` (≥ 10 NAO_RECONHECIDO from one IP in 1 min)
  - `forca_bruta_codigo` (≥ 5 session-code checks failing from one IP in 5 min)
  - `registro_nao_confiavel` (signature or validity failure)
  - `sondagem_limiar` (≥ 15 near-identical inputs from one IP in 2 min)
  - `limiter_indisponivel`
- **Incidents:** opened when a high-severity event occurs (`forca_bruta_codigo`, `registro_nao_confiavel`) or when ≥ 3 medium events come from the same `ipHash` in 5 min. An incident has an id, severity, first and last seen, count, and a link to the `/incidente` runbook. It is deduplicated while open (15 min).
- **Alert:** POST JSON to `PEGAFRAUDE_ALERT_WEBHOOK` when set (Discord/Slack-compatible `content` text), with a 2 s timeout. It never blocks or fails the user request. Without a webhook, incidents show up only on `/sentinel` and in the logs.
- `/sentinel` is public and read-only, and shows masked data only.
- **Attack simulation:** it injects synthetic events, tagged `simulado: true`, through the detector. It never sends real traffic and never touches the real rate-limit buckets.
- **Load test:** `scripts/carga.ts` uses autocannon (MIT). It refuses any target other than `localhost`/`127.0.0.1` or the `pegafraude.vercel.app` / `*.vercel.app` deployments of this project. Results go to `docs/carga.md`.
- **Security headers:**
  - CSP: self, plus inline styles as Next needs them;
  - `frame-ancestors 'none'`;
  - HSTS;
  - Permissions-Policy (camera, microphone, geolocation off);
  - the existing headers stay.
- **Store hygiene:** Upstash is used only when `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`/`KV_REST_API_TOKEN`) are set. Dependencies: `@upstash/ratelimit`, `@upstash/redis`, `autocannon` (dev only), all MIT.
- **Branding:**
  - The product name stays "PegaFraude", and the modules are "PegaFraude Trust", "Shield", "Guardian", "SafeSign" and "Sentinel". "Glina X" names are never used for modules.
  - Module map: Trust = `/oficial`, `/comunicados`; Shield = `/verificar`, `/protocolo`, `/assessor`; Guardian = the Lina explanations (labeled in the Lina boxes); SafeSign = `/carteira`; Sentinel = `/sentinel`, `/incidente`.

**Never:**
- Testing, scanning or load-testing any system other than our own deployment or localhost.
- Storing raw IPs, raw inputs or secrets in events.
- Making verdicts depend on the store.
- Changing risk weights or the registry.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Under limit | 5 requests/min from one IP | normal responses | N/A |
| Over limit | 21st `/api/verificar` in 1 min | 429, `Retry-After`, Portuguese message; event `limite_excedido` | N/A |
| Store down | Upstash throws | request allowed; event `limiter_indisponivel` (memory) | logged |
| Code brute force | 6 failed session codes from one IP in 5 min | incident `forca_bruta_codigo` (alta); webhook called once | webhook timeout ignored |
| Probing | 16 near-identical inputs (edit distance ≤ 3) in 2 min | event `sondagem_limiar` | N/A |
| Untrusted registry | verify with tampered registry | event `registro_nao_confiavel`; incident alta | N/A |
| Duplicate incident | same pattern repeats within 15 min | same incident, count++, no new webhook | N/A |
| Chain integrity | events appended | each `hash` = SHA-256(prevHash + canonical event); `/api/sentinel/eventos` returns `cadeiaValida: true`; a tampered entry → false | N/A |
| Simulation | click "Simular força bruta" on `/sentinel` | synthetic events → incident visible, marked `simulado` | N/A |
| Load test target guard | `pnpm carga https://example.com` | refuses with an explanation, exit 1 | N/A |

</frozen-after-approval>

## Code Map

- `apps/web/app/api/{verificar,transacao/decodificar,sessao}/route.ts` -- add the limiter and event hooks. Keep the existing body caps and the fail-closed bodies.
- `apps/web/lib/{body.ts,session.ts,registry.ts}` -- shared helpers. Add `lib/sentinel/*` beside them. Keep pure detection logic in `packages/core/src/sentinel/` so it can be tested.
- `packages/core/src/canonical.ts` -- canonical JSON for the hash chain.
- `apps/web/next.config.ts` -- headers block. Extend it.
- `apps/web/app/{page.tsx,layout.tsx,globals.css,lina-pose.tsx}` -- home, nav (the 8 links now wrap on mobile), Lina boxes in `verificar/verifier.tsx` and `carteira/checker.tsx`.
- `README.md` -- restructure by moment and module. Keep the existing technical sections.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/sentinel/{events.ts,detector.ts,chain.ts,mask.ts}` -- event types, masking, hash chain, sliding-window detector with thresholds in one table, incident dedupe -- pure logic.
- [x] `apps/web/lib/sentinel/{store.ts,limiter.ts,alert.ts,ip.ts}` -- memory and Upstash stores behind one interface, limiter, webhook alert with timeout, IP extraction and hashing -- runtime.
- [x] API routes wired to limiter and events, plus `GET /api/sentinel/eventos` (masked events, incidents, chain status) and `POST /api/sentinel/simular` (body `{cenario: 'forca_bruta'|'rajada'|'sondagem'}`, its own limit of 5/min) -- endpoints.
- [x] `apps/web/app/sentinel/page.tsx` -- PegaFraude Sentinel: active limits, recent events table, incidents with severity chips, chain status, simulation buttons, link to `/incidente` -- demo.
- [x] `scripts/carga.ts` + `pnpm carga` + `docs/carga.md` (results of a run against local `next start`: p50/p95, 2xx and 429 counts, showing the service stays up) -- load test.
- [x] `apps/web/next.config.ts` -- CSP, HSTS, Permissions-Policy -- headers.
- [x] Branding: home with the 3 moments and 5 module cards, nav grouped by module (wraps cleanly at 360 px), page titles "PegaFraude Trust · Registro oficial" etc., a "Guardian" label on Lina boxes, README reorganized -- narrative.
- [x] `packages/core/test/sentinel.test.ts` -- every matrix row that is pure logic, the chain tamper test, masking -- proof.

**Acceptance Criteria:**
- Given the deployed demo, when an evaluator clicks "Simular força bruta" on `/sentinel`, then an incident appears with severity and a link to the runbook, with no login.
- Given 25 rapid requests to `/api/verificar` from one client, then requests past the limit get 429 and the service keeps answering others.
- Given any event, then no raw IP, raw input text or secret appears in `/api/sentinel/eventos`.

## Verification

**Commands:**
- `pnpm test && pnpm typecheck && pnpm build` -- expected: all pass.
- `pnpm licenses list --prod` -- expected: no copyleft.
- `pnpm carga http://localhost:3000` (with `next start`) -- expected: report written; no 5xx.
