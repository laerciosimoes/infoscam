---
title: 'Delivery pack (AI-use declaration, /checklist, /metricas, 3-min video script) and shared Sentinel log on Upstash'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'e4062a2f25634b4059987b78e073ff2f7963b1b8'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/spec-sentinel-marca.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The submission is due 2026-12-04. The judges need to find each D-10 requirement working, the case-set numbers and a declared AI use, and the team needs a script for the 3-minute pitch video. Today the AI-use section in the README is a stub, the metrics exist only in test output, and there is no page that maps requirements to evidence. On top of that, `/sentinel` shows a different log depending on which Vercel instance answers, which looks broken in a demo.

**Approach:**
- Ship four delivery artifacts: `/checklist`, `/metricas` (generated from `fixtures/casos`, checked by a test), the README AI-use declaration and `docs/roteiro-video-3min.md`.
- Mirror every Sentinel event and incident to a shared Upstash log when Upstash is configured. The panel and the API then read that shared log; without Upstash they stay on the current in-memory view.

## Boundaries & Constraints

**Always:**
- **Honest checklist:**
  - Every item gets a status: `feito` (with a link to the live route or doc that proves it), `parcial` or `pendente` (each with one line saying what is missing).
  - It covers the briefing's 5 phases, RF1–RF8, the non-functional bullets and the submission checklist (public repo, demo with no login, video, licenses, AI declared).
  - The Laboratório phase is `pendente` until the lab link arrives.
  - RF6 (investor report opens an incident) is `pendente`.
- **Metrics:**
  - The numbers come only from running the real engine over `fixtures/casos`, in `scripts/gen-metricas.ts`, which writes `apps/web/app/metricas/metricas.json`.
  - A vitest test fails when the committed JSON differs from a fresh run, the same pattern as `roteiro.test.ts`.
  - The page shows detection %, false-positive %, exact-band count, the split between messages and transactions, the per-case table (id, description, expected band, obtained band) and a link to `docs/carga.md` for latency. It never shows internal scores.
- **AI-use declaration:** it names the tools, the parts they produced and how the result was validated (tests, three independent AI reviewers, human review). It states that the product itself uses no LLM: Lina's text comes from fixed templates.
  - Decision (user, 2026-11-28): name Claude Code (Anthropic, Claude Opus) with the BMad Method for code, tests and docs in this repo. Also name ChatGPT (OpenAI) and Gemini (Google), used by the team outside this repository as support for research and preparation. The wording must let the team refine that usage line.
- Decision (user, 2026-11-28): keep the delivery pack and the shared Sentinel log in one spec and one PR, accepting the ~2,100-token size.
- **Video script:** pt-BR, scene by scene with time marks and a total of at most 3:00. It uses only the production URL `https://pegafraude.vercel.app` and covers problem, 3 moments, a live verificar, carteira, protocolo/assessor, Sentinel simulation, metrics and close.
- **Shared Sentinel log:**
  - **Detection:** detection windows stay per instance, unchanged. Only the resulting events and incidents are mirrored.
  - **Event chain:** the shared log is its own hash chain, with the same `chainEvent`/`verifyChainState` and the same 500-event ring. Appends are atomic through a Redis Lua script with an expected `prevHash` (compare-and-append, retried up to 3 times by re-chaining onto the current head).
  - **Incidents:** they are upserted by dedupe key (rule + ipHash, or `*` for global rules, + simulado) with a 15-minute open window. The first writer's id wins, later reports raise `contagem` and `ultimoVisto`, and at most 50 are kept.
  - **Alerts:** the webhook is sent only when the shared upsert reports a new incident; it falls back to the local `novoIncidente` decision when the shared write fails. Simulated incidents still never alert.
  - **Writes:** mirroring runs after the response (`after`) with a 1 s timeout. A failure is logged and never affects the response or the verdict.
  - **Simulation:** `/api/sentinel/simular` awaits its mirror write, so the next `GET` shows the incident on any instance.
  - **Reads:** the panel and the API read the shared log (newest 100 shown) with `armazenamentoEventos: 'upstash' | 'memoria'`. If the read fails, they fall back to memory and say so in `instancia`.
  - **Privacy:** only the already-masked event and incident objects go to Redis. Probe samples and raw input never do.
- **Navigation and copy:** `/checklist` and `/metricas` are linked from the home page and the footer, not from the module nav. All copy is in pt-BR.

**Never:**
- Inventing or hand-typing a number on `/metricas`.
- Marking a requirement `feito` without a working link.
- Changing risk weights, the registry, rate limits or detector thresholds.
- Making a verdict depend on Redis.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cross-instance view | event logged on instance A; GET served by B | B shows it; `armazenamentoEventos: 'upstash'`; `cadeiaValida: true` | N/A |
| Concurrent appends | two instances append with the same head | both events stored, one chain, valid | retry ≤ 3, then log and drop |
| Duplicate incident | A and B both open `forca_bruta_codigo` for the same ipHash within 15 min | one incident (first id), contagem summed; one webhook | N/A |
| Redis down on read | GET while Redis errors | in-memory view, `armazenamentoEventos: 'memoria'` | logged |
| Redis down on write | verify while Redis errors | normal response; local alert decision | logged |
| Tampered shared entry | one stored event edited | `cadeiaValida: false` | N/A |
| Stale metrics | engine or fixture changed, JSON not regenerated | metrics test fails, saying to run `pnpm gen-metricas` | N/A |

</frozen-after-approval>

## Code Map

- **`apps/web/lib/sentinel/store.ts`:**
  - `upstashEnv()` and the `Redis` construction: reuse them (export a shared `getRedis()`).
  - The rate-limit `RateLimitStore` path: leave it unchanged.
- **`apps/web/lib/sentinel/limiter.ts`:**
  - `dispatch()` is the single hook every route uses for occurrences. Mirror there inside `after()`, and move the alert decision after the shared upsert.
  - `getSentinel()` stays the in-memory detector.
- **`apps/web/lib/sentinel/view.ts`:** `publicView()` becomes async and reads shared first. Its `satisfies View` ties it to `app/sentinel/panel.tsx`: update `View` with `armazenamentoEventos`.
- **`apps/web/app/api/sentinel/{eventos,simular}/route.ts`:** await the async view, and make simular await its mirror.
- **`packages/core/src/sentinel/chain.ts`:** reuse `chainEvent`, `verifyChainState` and `GENESIS_HASH`. Put a pure `rechain(head, event)` helper and the incident-merge logic in a new `packages/core/src/sentinel/shared.ts` so they can be tested without Redis. The Lua is only the atomic compare-and-append and upsert.
- **`packages/core/src/sentinel/events.ts`:** `LIMIARES.maxEventos` (500), `maxIncidentes` (50) and `incidenteAbertoMs` are the single source.
- **`packages/core/test/casos.test.ts`:** `classify`/`classifyTx`/loaders. Extract them into `packages/core/src/casos.ts` (exported as `@pegafraude/core/casos`, Node-only, fs + path) and reuse them in both the test and `scripts/gen-metricas.ts`. `NOW` and `loadSigned` come from `test/helpers.ts`, which the script needs too: move the fixed date into the shared module.
- **`scripts/gen-roteiro.ts` + `packages/core/test/roteiro.test.ts`:** the pattern for the generator and freshness test. Add `"gen-metricas"` to the root `package.json`.
- **`apps/web/app/modulos.ts`, `layout.tsx`, `page.tsx`:** footer and home links. `NAV` stays.
- **`README.md`:**
  - the section "Declaração de uso de IA" (around line 455): replace it;
  - the routes table: add the 2 pages;
  - the Sentinel limitation lines (around 339): update them.
- **Requirement source:** `docs/PegaFraude_Hacklab_GLINA.pdf` (phases, RF1–RF8, NFRs, metrics) and the memory rules (submission checklist).

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/sentinel/shared.ts` + `test/sentinel-shared.test.ts`: rechain, incident merge, ring trim, tamper detection; matrix rows for concurrency, dedupe and tamper with a fake store.
- [x] `apps/web/lib/sentinel/shared-log.ts`: the Upstash adapter (Lua compare-and-append, incident upsert, read, 1 s timeout), plus wiring in `store.ts`, `limiter.ts`, `view.ts`, `panel.tsx` and both sentinel routes.
- [x] `packages/core/src/casos.ts`, `scripts/gen-metricas.ts`, `apps/web/app/metricas/{page.tsx,metricas.json}`, `test/metricas.test.ts`, with `casos.test.ts` refactored onto the shared loader.
- [x] `apps/web/app/checklist/page.tsx` (data in `checklist.ts`): items with status chips and links, plus a test that every `feito` item has an `href`.
- [x] `README.md` (AI declaration, routes, shared log) and `docs/roteiro-video-3min.md`.
- [x] Home and footer links.

**Acceptance Criteria:**
- Given production with Upstash, when the evaluator clicks "Simular força bruta" and reloads `/sentinel` several times, then the same incident and events appear every time.
- Given `/metricas`, then every number equals what `pnpm test` prints for the case set.
- Given `/checklist`, then every `feito` item opens a working page, and Laboratório and RF6 show as pending.

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter ECH, Verification Gap VG). Route: patch unless noted. Process note: no intent_gap/bad_spec entries, so no loopback.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| 1 | VG: `alertFor` webhook decision untested | medium | No test imports limiter.ts; extract pure decision to core and test. patch |
| 2 | ECH: first upsert failed (local alert sent), a later upsert creates the shared incident → second alert | medium | `alertFor` uses `s.novo` alone; alert only when `o.novoIncidente && (s ? s.novo : true)`. patch (grouped with 3) |
| 3 | ECH: delta 0 report re-creates an expired shared incident with novo=true | low | Same root cause as 2: alert rule fixes the harm. patch |
| 4 | ECH/BH: concurrent `mirror()` calls on one instance double-count `DeltaTracker` and race `knownHead` | medium | `after()` callbacks of concurrent requests run in parallel; pending() read before await. Serialize mirror per instance with a promise chain. patch |
| 5 | ECH/BH: timeout does not cancel the write; late success + local fallback can double-alert | low | Real but needs >1 s Upstash latency plus a cross-instance race; serialization (4) bounds the state mutation; document in README limits. patch (doc) |
| 6 | ECH: simular with `dispatchNow` → null while shared read succeeds returns no incident | medium | ids filter the shared view, which lacks the local incident; fall back to the local incidents in the response. patch |
| 7 | VG/ECH/BH: dispatchNow `later(alertFor)` lacks catch | low | Direct correction: add `.catch` logging. patch |
| 8 | VG/ECH/BH: /metricas "meta atingida" from rounded % while test uses raw ratio; wording >/< vs ≥/≤ | low | Boundary-only; direct correction: compare raw counts, wording "pelo menos 90%" / "no máximo 2%" everywhere. patch |
| 9 | VG: shared snapshot newest-first incident order unasserted | low | Cheap two-incident assertion. patch |
| 10 | ECH: panel `isView` rejects responses without `armazenamentoEventos` (rolling deploy) | low | Direct correction: treat missing as 'memoria'. patch |
| 11 | BH: no CI, stale metricas.json can deploy despite page claim | medium | No `.github/workflows`; Vercel build skips vitest. Add a CI workflow (test + typecheck). patch |
| 12 | BH: video script assumes Upstash in prod | low | Add pre-recording check of `armazenamentoEventos: "upstash"`. patch |
| 13 | BH: "três revisores" claim unbacked | low | Backed by each spec's Review Triage Log in `_bmad-output/implementation-artifacts/`; link it. patch. Placeholder line kept by user decision (team refines it) |
| 14 | BH: checklist hardcodes "12 mensagens maliciosas" | low | Derive from metricas.json. patch |
| 15 | BH: README misses per-instance dedupe copies and creation-order caveats | low | Direct doc addition. patch |
| 16 | VG/BH: Upstash adapter Lua and `publicView` fallback untested (fake backend only) | medium | Needs a Redis or web test harness; manual live run on two instances done by implementer. defer |
| 17 | BH: simulations share the 500-ring and can evict real evidence globally | medium | Pre-existing per instance (simulation already used the in-memory ring); now global. Fix needs separate keys — not settled by spec. defer |
| 18 | BH: dropped batches leave an invisible hole in a "valid" chain | medium | Only after 3 concurrent retries; needs a new meta counter and UI. defer |
| 19 | ECH: sequential multi-incident upserts may exceed 1 s | low | Batches carry 1–2 incidents; reject (unlikely, adds complexity) |
| 20 | ECH: malformed stored incident fields not validated | low | Only our code writes the key; reject |
| 21 | ECH: anchor regex drops `_` | low | No README anchor has `_`; reject |
| 22 | ECH: degraded read shows instance memory, contrary to AC | false | Fallback is the specified behavior (spec Reads rule); AC holds when Upstash is healthy |
| 23 | BH: checklist coverage test omits 2 items; core test imports web file | low | Cross-package import already the pattern (roteiro.test); omission harmless; reject |
| 24 | BH: repo URL defined three times | low | No named harm; reject |
| 25 | BH: full 500-event read per poll, no EVALSHA | low | Well inside free-tier limits at demo traffic; reject |
| 26 | BH: metricas.json and spec missing from diff | false | Excluded from the review diff on purpose; both are in the tree |

## Verification

**Commands:**
- `pnpm test && pnpm typecheck && pnpm build`: all pass.
- `pnpm licenses list --prod`: no copyleft.

**Manual checks:**
- After deploy: 3 GETs to `/api/sentinel/eventos` return the same `cadeia.ultimoHash` and `armazenamentoEventos: 'upstash'`.
