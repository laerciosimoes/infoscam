---
title: 'Risk analyzers (domain, CNPJ, Pix, message text), risk engine and Lina'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'bca4d2edd4d1448a542be188665d38c93a5c68f9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/docs/arquitetura-inicial.html'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Today an unknown item only says `NAO_RECONHECIDO / não consta no registro oficial`. The investor gets no reason and no risk level. A pasted scam message mixing official and fake items can also look legitimate (a green CNPJ next to a fake link).

**Approach:** Add pure analyzers for domain, CNPJ, Pix (keys and BR Code) and message text. Each one emits weighted signals with a short Portuguese explanation. A risk engine combines them per the briefing (group caps, 0–29 baixo / 30–69 atenção / 70–100 perigo, decisive rules). Lina templates turn the result into a 1–2 sentence alert. External facts (domain age, TLS, DMARC, CNPJ cadastral data) come from a fictional-world fixture provider behind an async interface with timeouts.

## Boundaries & Constraints

**Always:**
- Registry stays the only source of OFICIAL. Regra 3: an item in the signed registry is OFICIAL and its heuristic risk is informational only.
- Regra 1: a request for a seed phrase/recovery phrase or wallet password anywhere in the text gives the message `perigo`, always.
- Group caps (max points): CNPJ 20, domínio 25, conteúdo 25, Pix 15, carteira 15 (no wallet signals yet). Score = sum of capped groups, clamped to 0–100.
- Public API never exposes the numeric score; it exposes `risco` (`baixo | atencao | perigo`) and `motivos`. Score exists only in core results for tests and metrics.
- Provider lookups are async with a 3 s timeout per lookup and an 8 s total budget. Timeout, error or unknown entity emits an informational signal ("não foi possível consultar …") and never makes an item OFICIAL.
- Message-level summary: `geral.risco` is the worst item/text risk. `geral.lina` is one Lina sentence. If any extracted item is not OFICIAL, the summary must not read as "this message is legit".
- Lina tone: calls attention without scaring, never recommends investments, always points to the official channel.
- All world data is fictional and lives in versioned fixtures. No network calls in tests.
- Dependencies stay permissive (MIT/Apache/BSD/ISC).

**Never:**
- HTML page analyzer, wallet/transaction decoder, rate limit, live RDAP/BrasilAPI providers, LLM-generated text (later specs).
- Changing the registry schema or re-signing the registry.
- Showing a numeric score in the UI or API.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| New lookalike domain | `https://aurora-investimentos-resgate.example` (fixture: registered 4 days ago, cert 2 days old, no DMARC) | `NAO_RECONHECIDO`, `perigo`; motivos include domain age and "imita aurora-investimentos.example" | N/A |
| Homoglyph domain | `https://аurora-investimentos.example` (Cyrillic a) | `NAO_RECONHECIDO`, at least `atencao`; motivo "usa letras parecidas com as de um domínio oficial" | N/A |
| Old unrelated domain | `https://padaria-do-ze.example` (fixture: 6 years old, DMARC ok) | `NAO_RECONHECIDO`, `baixo`; Lina still says only the registry makes something official | N/A |
| Domain absent from fixtures | `https://desconhecido-total.example` | `NAO_RECONHECIDO` with motivo "não foi possível consultar a idade do domínio"; risk from remaining signals only | provider returns unknown |
| Provider timeout | fixture provider delayed > 3 s | item still answered under 8 s total; motivo "não foi possível consultar …"; never OFICIAL | timeout caught |
| Young / inactive CNPJ | CNPJ in fixtures opened 21 days ago, CNAE unrelated to finance, name differs from brand | `atencao` or worse, with each reason | N/A |
| CNPJ baixado | fixture `situacao: BAIXADA` | `perigo`-contributing signal "CNPJ baixado na Receita" | N/A |
| Pix CPF key | `123.456.789-09` presented as payment key | `pix` item (kind `cpf`), signal "chave de pessoa física para pagamento em nome de empresa" | N/A |
| BR Code | Pix copia-e-cola with merchant name ≠ official and valid CRC | items for the key inside; signal "favorecido diferente da empresa oficial" | invalid CRC → signal "código Pix adulterado (CRC inválido)" |
| Fee / urgency text | message with "taxa de liberação" and "hoje" | text signals in conteúdo group; `geral.risco` ≥ `atencao` | N/A |
| Seed phrase request | "informe suas 12 palavras de recuperação" | `geral.risco = perigo` (Regra 1) even with no other items | N/A |
| Mixed message | fake link + official CNPJ + official Pix | CNPJ/Pix `OFICIAL`; link `perigo`; `geral.risco = perigo`; Lina warns about the message as a whole | N/A |
| Official only | official link alone | `OFICIAL`, `geral.risco = baixo`, Lina confirms and still suggests the official channel for payments | N/A |

</frozen-after-approval>

## Code Map

- `packages/core/src/oracle.ts` -- `verifyInput` (sync) and `lookup`. Wrap: a new async `analyzeInput` calls `verifyInput`, then runs analyzers on non-OFICIAL items. Keep `verifyInput` and its tests unchanged.
- `packages/core/src/detect/extract.ts` -- `DETECTORS` table with priority-based overlap resolution. Add CPF Pix and BR Code detectors here. BR Code must win over the inner key and the URL fragments.
- `packages/core/src/detect/normalize.ts` -- reuse `normalizeLinkHost` (punycode, private suffixes) and `normalizePixKey`.
- `packages/core/src/detect/cnpj.ts` -- reuse `isValidCnpj` and `cnpjChars` (alphanumeric aware).
- `packages/core/src/request.ts` -- unchanged. `apps/web/app/api/verificar/route.ts` switches to `await analyzeInput(...)` and strips `pontuacao`.
- `apps/web/app/verificar/verifier.tsx` -- renders items. Add risk chip, motivos and the top `geral` Lina box.
- `registry/registro.json` -- read only. Official brand derives from `company.name` and `domains`.

## Tasks & Acceptance

**Execution:**
- [x] `fixtures/world/{domains.json,cnpjs.json}` + `packages/core/src/providers/{types.ts,fixture.ts}` -- `WorldProvider` (async `domainInfo(host)`, `cnpjInfo(cnpj)`) plus the fixture implementation, with optional artificial delay for tests -- deterministic external facts.
- [x] `packages/core/src/analyzers/{signal.ts,domain.ts,cnpj.ts,pix.ts,brcode.ts,text.ts}` -- `Signal {id, grupo, peso, motivo, decisivo?}`. Domain: age < 30 d, cert < 15 d, no DMARC, lookalike via edit distance ≤ 2 / brand-token containment / punycode skeleton, unusual TLD. CNPJ: invalid, situação ≠ ATIVA, opened < 90 d, non-financial CNAE, name divergent from brand. Pix: CPF/phone/email key not in registry, BR Code EMV TLV parse + CRC16-CCITT, merchant name ≠ official. Text: fee/"taxa de liberação", urgency, request for seed phrase/password (decisive) -- explainable signals.
- [x] `packages/core/src/detect/extract.ts` + `normalize.ts` -- CPF detector (check digits; formatted `ddd.ddd.ddd-dd`, or unformatted when it fails the phone pattern) and BR Code detector (`000201…6304XXXX`) -- new Pix entry points.
- [x] `packages/core/src/risk/engine.ts` -- group caps, bands, decisive rules, Regra 3, `scoreItem` + `summarize` -- single place for thresholds.
- [x] `packages/core/src/lina/templates.ts` -- template per band and per situation (official only, mixed, seed phrase, nothing found). Pure functions -- deterministic tone.
- [x] `packages/core/src/analyze.ts` -- `analyzeInput(text, signedRegistry, now, provider)` → `{itens[{…, risco?, motivos}], geral{risco, lina}, registro, pontuacao (internal)}` with timeouts -- orchestration.
- [x] `packages/core/test/{analyzers,risk,analyze}.test.ts` -- every matrix row, CRC/TLV unit tests, timeout test with fake timers -- proof.
- [x] `fixtures/casos/{legitimos,maliciosos}/*.json` (≥ 6 each: input text + expected band/verdict) + `packages/core/test/casos.test.ts` -- computes detection rate and false-positive rate; asserts ≥ 90% detection and ≤ 2% FP on the set -- briefing quality target, start of the test set.
- [x] `apps/web/app/api/verificar/route.ts`, `apps/web/app/verificar/verifier.tsx`, example buttons -- async analysis, strip score, show risk chip + motivos + Lina summary; add examples for seed phrase, BR Code and CPF -- demo.
- [x] `README.md` -- risk model, signals table, test-set metrics command -- documentation for evaluators.

**Acceptance Criteria:**
- Given any input, when `/api/verificar` responds, then the JSON contains no `pontuacao`/score field.
- Given the fixture provider, when `pnpm test` runs, then it makes no network calls and the case-set test prints detection and FP rates.
- Given the deployed demo, when an example button is clicked, then the risk chip, motivos and Lina sentence appear in under 10 s.

## Design Notes

Signal weights are starting points, as the briefing itself says. Keep them in one table in `risk/engine.ts` so the weekly calibration has one place to change. BR Code is parsed as EMV TLV: ID 26 holds the GUI `br.gov.bcb.pix` and the key (subfield 01), ID 59 the merchant name, ID 63 the CRC16-CCITT (poly 0x1021, init 0xFFFF) over everything up to and including `6304`.

## Verification

**Commands:**
- `pnpm test` -- expected: all pass, case-set metrics printed.
- `pnpm typecheck && pnpm build` -- expected: success.
- `pnpm licenses list --prod` -- expected: no copyleft.
