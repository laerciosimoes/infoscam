---
title: 'MVP skeleton: signed official registry, oracle and verify pages'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '66433fe65b4a9c3a3d8321521176c9db7b063f7b'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/docs/arquitetura-inicial.html'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** PegaFraude has no code yet. The Hacklab D-10 needs a public, browser-only demo where an investor pastes something and learns whether it is official, checked against a signed registry.

**Approach:** Create a pnpm TypeScript monorepo (`apps/web` Next.js App Router, `packages/core` pure functions). Add a fictional official registry signed with Ed25519. Add a fail-closed oracle, an input-type detector/extractor, `/api/registro` and `/api/verificar`, and pages `/oficial` (signature verified in the browser) and `/verificar` (single input box, oracle-only verdicts).

## Boundaries & Constraints

**Always:**
- Fail-closed: OFICIAL only when the item is in the registry AND the signature is valid AND the registry is within validity. Any error, invalid signature or expired registry gives `NAO_FOI_POSSIVEL_CONFIRMAR`, never OFICIAL.
- Public key pinned in code (`packages/core`). The browser never trusts a key served next to the registry.
- Signature over canonical JSON (sorted keys, no whitespace) of the registry payload.
- Private key only via env (`PEGAFRAUDE_SIGNING_KEY`, hex); never committed. `.env.example` documents it.
- All data fictional: company "Aurora Investimentos S.A. (fictícia)", `.example`-style domains, CNPJ with valid check digits, Sepolia-style addresses.
- Dependencies MIT/Apache/BSD/ISC only. No LGPL/GPL/AGPL.
- UI copy in Brazilian Portuguese; code, comments and docs identifiers in English.
- Input validated with zod; max input 5,000 chars; inputs never echoed as HTML.

**Never:**
- Risk analyzers (CNPJ data, domain age, HTML, Pix BR Code parsing), risk score, Lina, wallet decoder, rate limit, Redis, testnet anchoring, deployment (later specs).
- Login, accounts or anything the evaluator must install.
- A numeric risk score in public responses.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Official link | `https://www.aurora-investimentos.example/resgate` (domain in registry) | item `{tipo:"link", veredito:"OFICIAL"}` | N/A |
| Unknown lookalike | `https://aurora-investimentos-resgate.example` | `NAO_RECONHECIDO`, motivo "não consta no registro oficial" | N/A |
| Official CNPJ, any formatting | `12345678000195` or `12.345.678/0001-95` | normalized match → `OFICIAL` | N/A |
| Invalid CNPJ check digits | `12.345.678/0001-00` | `NAO_RECONHECIDO`, motivo "CNPJ inválido" | N/A |
| Wallet, case-insensitive | official address in upper/lower case | `OFICIAL` | N/A |
| Pix key (email/phone/EVP) | official Pix key | `OFICIAL`; unknown key → `NAO_RECONHECIDO` | N/A |
| Session code | active code `PF-482913`; expired code | active → `OFICIAL`; expired → `NAO_RECONHECIDO` (motivo "código expirado") | N/A |
| Whole message | text with a link + CNPJ + Pix key | one result item per extracted entity, in order of appearance, deduplicated | N/A |
| Nothing recognizable | `olá, tudo bem?` | 200, `itens: []`, message "nenhum link, CNPJ, Pix, carteira ou código encontrado" | N/A |
| Tampered registry | payload changed after signing | every item `NAO_FOI_POSSIVEL_CONFIRMAR`; `registro.assinatura_valida:false` | log, no throw to client |
| Expired registry | `valido_ate` in the past | all `NAO_FOI_POSSIVEL_CONFIRMAR` | same |
| Bad request | empty / >5,000 chars / non-JSON | 400 with Portuguese error message | zod error → 400 |

</frozen-after-approval>

## Code Map

Greenfield repository: only `docs/`, `_bmad/`, `.claude/`, `_bmad-output/` and `.gitignore` exist. Do not modify `_bmad/`, `.claude/` or `docs/PegaFraude_Hacklab_GLINA.pdf`.

- `docs/arquitetura-inicial.html` -- target architecture, repo layout, API contract (reference only).
- `.gitignore` -- already ignores `node_modules`, `.next`, `.env*` (except `.env.example`), `.vercel`.

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.npmrc`, `.env.example` -- workspace root; scripts `dev`, `build`, `test`, `typecheck`, `sign-registry` -- single entry point for everything.
- [x] `packages/core/src/canonical.ts` -- deterministic JSON stringify (sorted keys, recursion, rejects non-finite numbers) -- signature input must be byte-stable.
- [x] `packages/core/src/registry/{types.ts,public-key.ts,verify.ts}` -- registry types (version, issued_at, valid_until, company, domains, cnpjs, pix_keys, wallets{network,address,label}, contracts, session_codes{code,expires_at}); pinned public key; `verifyRegistry(signed, now)` returning `{ok, reason}` -- oracle trust root.
- [x] `packages/core/src/detect/{normalize.ts,cnpj.ts,extract.ts}` -- normalizers (URL → lowercase registrable host via `tldts`, CNPJ digits plus check-digit validation, EVM address lowercase, Pix email/phone/EVP, session code `PF-\d{6}`); `extractEntities(text)` -- one detector for single values and whole messages.
- [x] `packages/core/src/oracle.ts` -- `verifyInput(text, signedRegistry, now)` → `{itens, registro:{versao, assinatura_valida}}`, fail-closed per matrix -- core decision.
- [x] `packages/core/test/*.test.ts` -- vitest covering every I/O matrix row plus canonical stability -- proof of the rules.
- [x] `scripts/sign-registry.ts` + `registry/registro.json` + `registry/registro.sig.json` -- reads payload and env key, writes signature `{alg:"Ed25519", kid, signature}`; `scripts/gen-keypair.ts` prints a new key pair -- reproducible signing without committing secrets.
- [x] `apps/web` Next.js app: `app/api/registro/route.ts` (GET payload + signature), `app/api/verificar/route.ts` (POST `{entrada}` → oracle), `app/verificar/page.tsx` (single box, example buttons, verdict chips), `app/oficial/page.tsx` (client fetches `/api/registro`, verifies with pinned key in the browser, shows company, version, validity, OK/FAIL), `app/page.tsx` (landing linking both) -- demo surface.
- [x] `README.md` -- what it is, how to run/test, how to sign the registry, fictional data, licenses, AI-use declaration stub -- required by edital 9.2.

**Acceptance Criteria:**
- Given a fresh clone, when running `pnpm install && pnpm test && pnpm build`, then all pass with no network calls in tests.
- Given `pnpm dev`, when opening `/verificar` and clicking an example button, then a verdict appears without login or install.
- Given `/oficial`, when the page loads, then it states that the signature was verified in the browser with the pinned key, and shows registry version and validity.
- Given `pnpm sign-registry` without `PEGAFRAUDE_SIGNING_KEY`, then it exits non-zero with a clear message and writes nothing.
- Given `pnpm licenses list` (or equivalent), then no production dependency has a copyleft license.

## Design Notes

Ed25519 via `@noble/ed25519` v3 (MIT) with `@noble/hashes` sha512 configured for sync use in Node and browser. Committed registry signed with a demo key whose private half stays local; the public key is pinned in `public-key.ts`. Rotating keys means updating the pin, and that is intentional. Registry validity is 30 days from issue so the demo works through the 07/12 award ceremony.

## Verification

**Commands:**
- `pnpm test` -- expected: all core tests pass.
- `pnpm typecheck` -- expected: no errors.
- `pnpm build` -- expected: Next.js production build succeeds.
- `pnpm licenses list --prod` -- expected: only permissive licenses.

**Manual checks (if no CLI):**
- `curl -s localhost:3000/api/verificar -d '{"entrada":"..."}'` returns the matrix outcomes.
