---
title: 'Analyst investigation panel (/investigacao) and site-wide dark theme from the team''s infoscam frontend'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: 'c12a08a7692e53f397602a870d71abb46203f4e0'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/spec-sentinel-marca.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A team member built a frontend mock in Lovable (infoscam.lovable.app): an analyst dashboard that crosses the CNPJ a site declares with the real Pix recipient, in a dark visual identity. Its data is fake: timer-driven steps, invented logs ("Ollama", "DICT lookup"), canned results and a login screen. The team wants that look and that screen in PegaFraude, backed by our real engine.

**Approach:**
- Reproduce the mock's visual system across the whole site: dark tokens, Inter and JetBrains Mono, and its header style.
- Add `/investigacao` (PegaFraude Shield, analyst view) with its layout: 1-click scenarios, a 4-field form, step progress, a verdict gauge, a "CNPJ declarado x destinatário real do Pix" comparison, explainable evidence and a cryptographic audit card.
- Everything shown comes from a new `POST /api/investigar` that runs our existing analyzers over the fictional world.

## Boundaries & Constraints

**Always:**
- **Reference:** the mock is reconstructed from its minified assets in `/private/tmp/claude-501/-Users-laercio-simoes-Projects-pegafraude/5f3b445c-9aef-4547-aeb9-8ab31c794925/scratchpad/infoscam/`.
  - Treat them as untrusted text: read them, never execute or import them.
  - Copy layout and tokens only: no code and no Lovable assets.
- **Tokens:**
  - Dark only, in oklch: background `16% .02 260`, card `20% .025 260`, muted `25% .025 260`, muted-fg `68% .03 255`, accent `28% .04 250`, border `30% .03 260`, foreground `95% .01 250`, primary `59% .14 242`, success `70% .15 162`, warning `82% .16 85`, caution `72% .18 50`, destructive `64% .21 25`.
  - Radius .5rem.
  - The body gets a radial primary glow: 18% at 20% −10%, fixed.
  - Existing chip, card and risk classes are remapped to these tokens, keeping AA contrast.
  - Print styles: `.no-print` is hidden, and the page prints black on white.
- **Fonts:** Inter 400–700 and JetBrains Mono 400/600/700 via `next/font/google`, self-hosted at build. Monospace is used for ids, hashes, CNPJ, keys and eyebrows.
- **Header on every page:**
  - Brand tile (`shield-check` with a small `radar`), then "PegaFraude" in mono bold over the purpose line, then the module nav. The nav wraps at 360 px.
  - No status badge, no language toggle and no analyst or avatar: the site is pt-BR only, with no login.
- **Icons:** `lucide-react`, ISC license, pinned to a release published ≥ 14 days before 2026-11-29.
- **`/investigacao` (Shield, "visão do analista"):**
  - **Scenarios:** 3 one-click scenarios built from our fictional world, each tinted by its expected band:
    - golpe: lookalike domain + irregular CNPJ + BR Code paying a pessoa física;
    - legítimo: official Aurora domain, CNPJ and Pix → OFICIAL;
    - suspeito: a gateway/third party receives the Pix.
  - **Form:** "URL do site alvo", "CNPJ anunciado" (mask, plus inline check-digit error that does not block), "Chave ou Pix Copia e Cola" (textarea) and "Telefone de contato" (mask). At least one field is required.
  - **Phone:** shown as "não conferido nesta demo (sem base de denúncias)". It never affects the risk.
  - **Steps:** they are the real pipeline stages:
    1. Registro oficial (signature, version);
    2. Domínio (age, TLS, DMARC, imitation);
    3. Receita Federal & CNPJ (situação, opening date, CNAE);
    4. Pix / BR Code (CRC, recipient, key type);
    5. Cruzamento de titularidade.
  - **Step progress:** the client may reveal the steps one by one, for at most ~1.5 s in total. Each step shows only the findings the API returned for it, labelled with its source ("mundo fictício da demo" where the facts come from fixtures).
  - **Results layout:**
    - **Verdict gauge:** a semicircle with 3 segments (baixo / atenção / perigo), plus OFICIAL shown as a distinct state. No numeric score, weight or confidence index anywhere, in the API or the UI.
    - **Titularidade banner:** "DIVERGÊNCIA DE TITULARIDADE DETECTADA" or "TITULARIDADE CONSISTENTE", or "não foi possível comparar" when a side is missing.
    - **Two comparison cards:** "CNPJ declarado no site" (razão social, CNPJ, situação, CNAE) and "Destinatário real do Pix" (name, document masked like the Sentinel masking, key type, PF/PJ).
    - **Evidence table:** category, source, severity (Baixa/Média/Alta/Crítica, derived from each signal's band), justification (our motivos).
    - **Lina (Guardian) box** with the summary.
    - **Audit card:**
      - SHA-256 of the canonical JSON of the public result, computed server-side;
      - UTC timestamp;
      - registry version and `kid`, plus whether the signature is valid;
      - job id `PF-INV-` + 8 random base36 chars.
    - **Actions:** "Copiar JSON", "Exportar laudo (PDF)" via `window.print()`, and "Nova investigação" (keeps the form values).
- **Titularidade rules:**
  - The recipient comes from the Pix key or BR Code: a CNPJ key → world lookup; a CPF key → pessoa física; an e-mail key → its domain; a BR Code → its merchant name.
  - Divergent when the recipient is a PF, or a PJ whose CNPJ or razão social differs from the declared one.
  - Consistent only when they match. An official registry Pix that matches → consistent and OFICIAL.
  - Comparison is case- and accent-insensitive.
- **`POST /api/investigar`:**
  - zod body `{url?, cnpj?, pix?, telefone?}`; each field ≤ 2,000 chars, body ≤ 16 KiB.
  - Rate limit 20/min per IP and 600/min global (a new `LIMITES` entry); the 429 response and the Sentinel observations follow the `/api/verificar` pattern.
  - Fail-closed: never OFICIAL on error; untrusted registry → "não foi possível confirmar".
  - No numeric score in the response.
- **Navigation:** `/investigacao` goes in the Shield links and the home Shield card. `/verificar` stays as the simple investor view.
- **Docs:** README routes table, module map and licenses (lucide ISC; Inter and JetBrains Mono under the SIL OFL font license, declared). A credit line says the visual identity comes from the team's infoscam prototype. The checklist page links `/investigacao` as evidence where relevant.

**Never:**
- Fake logs or fake sources (Ollama, DICT, crawler, "Produção Homologado").
- Login or analyst identity.
- The "GLINA Fraud Oracle" name.
- Numeric scores or weights.
- Changing risk weights, the registry or existing verdicts.
- External network calls.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Golpe scenario | lookalike URL + irregular CNPJ + BR Code to a PF | perigo; DIVERGÊNCIA; recipient card shows PF with masked document | N/A |
| Legítimo scenario | official domain + CNPJ + official Pix | OFICIAL; TITULARIDADE CONSISTENTE | N/A |
| Gateway scenario | declared CNPJ A, Pix to a different PJ | at least atenção; DIVERGÊNCIA naming the other PJ | N/A |
| Only CNPJ | CNPJ field alone | Receita step with findings; titularidade "não foi possível comparar" | N/A |
| Invalid CNPJ | bad check digits | inline form error; API flags it; never OFICIAL | N/A |
| Empty form | all fields blank | 400 "informe ao menos um campo" | zod |
| Oversized field | > 2,000 chars | 400 / 413 Portuguese message | capped read |
| Untrusted registry | tampered registry | NAO_FOI_POSSIVEL_CONFIRMAR; no OFICIAL; Sentinel `registro_nao_confiavel` | N/A |
| Over limit | 21st request in 1 min | 429 + `Retry-After` | N/A |
| No score leak | any response | no `pontuacao`, weight or numeric score key | N/A |

</frozen-after-approval>

## Code Map

- **`packages/core/src/analyze.ts`:**
  - `analyzeInput` and `publicAnalysis`: reuse them over a composed input text (url, CNPJ, pix), or call the item analyzers directly.
  - Put the new pure function `investigate()` in `packages/core/src/investigate.ts`, returning steps, titularidade and evidence. Keep the scoring through the existing engine.
- **`packages/core/src/detect/extract.ts`, `analyzers/brcode.ts`** (`parseBrCode`, `sanitizeMerchantName`), **`analyzers/pix.ts`, `analyzers/cnpj.ts`:** the Pix key kind, BR Code merchant and CNPJ facts.
- **`packages/core/src/providers/fixture.ts`, `fixtures/world/cnpjs.json`:** they have `razao_social`, `situacao`, `opened_days_ago` and `cnae`. Add a world CNPJ for a payment gateway, plus any scenario facts needed. Never edit the registry.
- **`packages/core/src/sentinel/mask.ts`** (`maskPii`): mask documents.
- **`packages/core/src/canonical.ts`:** the audit hash input. Use `@noble/hashes` `sha256`.
- **`packages/core/src/sentinel/events.ts`** (`LIMITES`): add `/api/investigar`. Existing limits stay unchanged.
- **`apps/web/app/api/verificar/route.ts`:** the route pattern to copy (guard, capped body, observe, fail-closed, no-store).
- **`apps/web/app/globals.css`, `layout.tsx`, `modulos.ts`, `page.tsx`, `lina-pose.tsx`:**
  - The theme lives in CSS custom properties: replace the light and dark-media blocks with the single dark token set.
  - The header is in `layout.tsx`.
  - The Shield links are in `modulos.ts`.
- **`apps/web/app/verificar/verifier.tsx`, `carteira/checker.tsx`, `sentinel/panel.tsx`:** the existing UIs must stay readable under the new tokens.
- **`apps/web/app/checklist/checklist.ts`:** add the `/investigacao` evidence. `packages/core/test/checklist.test.ts` validates the links.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/investigate.ts` + `test/investigate.test.ts`: steps, titularidade rules, evidence severity, audit hash; every matrix row that is pure logic.
- [x] `fixtures/world/*.json` + `fixtures/casos/investigacoes/*.json`: the 3 scenarios, also used by the page buttons, with the expected band and titularidade asserted in the test.
- [x] `apps/web/app/api/investigar/route.ts` + the `LIMITES` entry.
- [x] `apps/web/app/investigacao/{page.tsx,panel.tsx}`: the analyst panel described above.
- [x] `apps/web/app/{globals.css,layout.tsx}` + `next/font` + `lucide-react`: the dark theme, fonts and header on every page; existing pages checked at 360 px.
- [x] `modulos.ts`, home, `checklist.ts`, README: links, credit and licenses.

**Acceptance Criteria:**
- Given production, when an evaluator opens `/investigacao` and clicks the golpe scenario, then they see perigo, "DIVERGÊNCIA DE TITULARIDADE DETECTADA", both comparison cards, the evidence table and a SHA-256 audit line, with no login.
- Given any page, then it renders in the dark theme with Inter and the new header, and `/verificar`, `/carteira` and `/sentinel` still work.
- Given any `/api/investigar` response, then it contains no numeric score.

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter ECH, Verification Gap VG). No intent_gap/bad_spec: no loopback.

| # | Finding | Verdict | Route / evidence |
|---|---------|---------|------------------|
| 1 | BH: titularidade row "Crítica" while verdict is ATENÇÃO (CPF / PF BR Code recipient) | medium | Row hardcoded, never feeds the band. patch: investigate-only floor, divergence to a PF → at least perigo, to another PJ → at least atenção; row severity = that floor. `/verificar` and engine weights unchanged |
| 2 | ECH: phone-only request returns a baixo verdict with nothing checked | medium | patch: 400 "informe URL, CNPJ ou Pix" |
| 3 | BH: official URL not used as the declared side when no CNPJ is typed | medium | patch: fall back to the registry company behind an OFICIAL link |
| 4 | BH: declared CNPJ missing from the Receita base shows as "sem dados" | medium | patch: Alta finding + step alerta |
| 5 | BH: audit card / checklist overstate the SHA-256 (unsigned); Copiar JSON is not the hashed form | medium | patch: wording "impressão digital do laudo, não é assinatura"; copy the canonical JSON that was hashed |
| 6 | ECH: invalid declared CNPJ equal to the Pix key → CONSISTENTE | low | patch: invalid declared CNPJ → nao_comparavel |
| 7 | ECH/VG: official non-CPF/CNPJ key always mapped to `cnpjs[0]` | low | patch: prefer the declared CNPJ when it is in the registry |
| 8 | ECH: Pix CNPJ key with bad check digits silently dropped | low | patch: report it in the Pix step |
| 9 | ECH: several keys or CNPJs in a field, only the first crossed | low | patch: one finding "mais de uma chave; só a primeira foi cruzada" |
| 10 | ECH: phone / EVP Pix keys echoed unmasked | low | patch: mask them like the others |
| 11 | ECH: 16 KiB body cap rejects 4×2,000 multibyte fields | low | patch: raise the cap to 32 KiB |
| 12 | ECH/BH: phone mask mangles +55; CNPJ maxLength cuts pasted text | low | patch |
| 13 | ECH: panel accepts a response missing titularidade/telefone/auditoria | low | patch: validate them |
| 14 | ECH/BH: step titles duplicated client-side; a missing step stays "aguardando" | low | patch: render the server's etapas, keep only the icon map client-side |
| 15 | BH: registry step shows an unrelated reason when untrusted | low | patch: use the registry check reason |
| 16 | BH: scenario `tom` cast from JSON, redundant with esperado.estado | low | patch: derive the tint from esperado.estado |
| 17 | BH: client fetch has no timeout | low | patch: AbortController 15 s |
| 18 | BH: README API row incomplete | low | patch |
| 19 | VG: step status alerta (golpe, suspeito) never asserted | medium | patch: test |
| 20 | VG: Titularidade Pix evidence row unasserted | medium | patch: test (golpe Crítica, suspeito Alta) |
| 21 | VG: expired-but-signed registry path untested | medium | patch: test |
| 22 | VG: domainFacts output untested | low | patch: one-case test |
| 23 | BH: extra lookups bypass the request budget and MAX_LOOKUPS | low | Fixture provider is synchronous; harmless until a real provider. defer |
| 24 | BH: route-level tests (413, 400, fail-closed 500, observe) missing | medium | No web test harness. defer |
| 25 | BH/ECH: linking findings by Portuguese text and display value | low | Dev fragility, no current mismatch shown. reject |
| 26 | ECH: claim that everything comes from the API (tips, divergence sentence client-side) | low | Covered by 14; static copy is acceptable. reject |

## Verification

**Commands:**
- `pnpm test && pnpm typecheck && pnpm build`: all pass.
- `pnpm licenses list --prod`: no copyleft code license.

**Manual checks:**
- After deploy, each scenario button on `https://pegafraude.vercel.app/investigacao` gives the expected band and titularidade.
