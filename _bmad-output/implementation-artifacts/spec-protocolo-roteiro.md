---
title: 'Verification protocol (isto é oficial?, live session codes, signed seals) and 30-minute incident runbook'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '025ee113c84c4fff8f2d34b79eda0d525e56e815'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/docs/arquitetura-inicial.html'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-esqueleto-mvp.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** D-10 requires two deliverables. The first is a verification protocol for the investor (seal, session code or an "isto é oficial?" page). The second is the company's response script for the first 30 minutes of a scam. Today session codes are static entries in the registry, there is no seal for official communications, and there is no runbook.

**Approach:**
- **`/protocolo` ("Isto é oficial?")** teaches the 3-step check and the "a empresa nunca pede" list.
- **Live session codes:** the assessor's official app (a demo page, no login) shows a 6-digit `PF-` code that rotates every 5 minutes, TOTP-style (HMAC over assessor id + time window, server secret). The investor checks the code in `/verificar` and sees the assessor's name.
- **Signed seals:** official communications are listed in the signed registry with an id (`PF-C-…`). Pasting the id or the seal shows the official text.
- **Runbook:** `/incidente` and `docs/roteiro-30-min.md` hold the 0–5 / 5–15 / 15–30 minute steps, roles and ready-to-send templates.

## Boundaries & Constraints

**Always:**
- Fail-closed: if the session secret is missing or the registry is untrusted, the code gives `NAO_FOI_POSSIVEL_CONFIRMAR`, never OFICIAL.
- Session codes:
  - Valid for the current and the previous 5-minute window only, compared in constant time.
  - The assessor must be listed in the signed registry.
  - The demo page's code is "copied" into `/verificar` by the user. Single-use is out of scope (stateless) and is stated in the UI and README.
  - Existing static `session_codes` keep working.
- Communications: id format `PF-C-AAAA-NNN`; title, date, summary and the official channel are in the signed registry. An unknown id → `NAO_RECONHECIDO` with "comunicado não consta no registro oficial". The seal is text plus a link to `/verificar?c=<id>`, and the page states that a seal image alone proves nothing.
- Registry schema gets `assessores[{id, nome, cargo}]` and `comunicados[{id, titulo, data, resumo, canal}]`. The registry is re-signed with the existing key (`.env`). Version bumps to 2; the validity window is unchanged.
- The secret comes from env (`PEGAFRAUDE_SESSION_SECRET`, ≥ 32 bytes hex). It is documented in `.env.example` and never committed.
- No login anywhere: the assessor app is a clearly labeled "demonstração do app oficial".
- UI copy in pt-BR, Lina tone. All data fictional.

**Never:**
- Storing state (no Redis/DB).
- Sending real SMS, e-mail or messages.
- Changing risk weights.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Live code, current window | code shown now for assessor "Marina Duarte" | `OFICIAL`, motivo "código do assessor Marina Duarte (Aurora), válido até HH:MM" | N/A |
| Previous window | code from 7 min ago (previous window) | `OFICIAL` | N/A |
| Expired | code from 12 min ago | `NAO_RECONHECIDO`, "código expirado ou inválido" | N/A |
| Random code | `PF-000000` | `NAO_RECONHECIDO` | N/A |
| Secret missing | env unset | `NAO_FOI_POSSIVEL_CONFIRMAR` for live codes; static registry codes still checked | logged |
| Official communication | `PF-C-2026-001` | `OFICIAL` + title, date, summary, channel | N/A |
| Fake communication | `PF-C-2026-999` | `NAO_RECONHECIDO`, "comunicado não consta no registro oficial" | N/A |
| Seal in a message | message containing `PF-C-2026-001` plus a fake link | comunicado `OFICIAL`, link `perigo`, overall at least `atencao` (mixed) | N/A |
| Tampered registry | assessores edited after signing | everything `NAO_FOI_POSSIVEL_CONFIRMAR` | N/A |

</frozen-after-approval>

## Code Map

- `packages/core/src/registry/types.ts` -- add `assessores`, `comunicados` (optional arrays defaulting to `[]`, so old payloads still parse).
- `packages/core/src/oracle.ts` (`lookup`, case `codigo`) -- add the live-code check after the static check. Add a `comunicado` entity type.
- `packages/core/src/detect/extract.ts` -- add a `PF-C-\d{4}-\d{3}` detector with priority over `PF-\d{6}`.
- `packages/core/src/analyze.ts`, `risk/engine.ts` -- the mixed-message floor already exists. The comunicado item is OFICIAL or not.
- `scripts/sign-registry.ts` -- re-sign after editing `registry/registro.json`. It needs `set -a; . ./.env; set +a`.
- `apps/web/app/layout.tsx`, `page.tsx`, `lina-pose.tsx` -- nav/home links and Lina poses.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/session/totp.ts` -- `sessionCode(secret, assessorId, window)`, `currentWindow(now)`, `verifyLiveCode(code, assessores, secret, now)` → `{assessor, validoAte}` | null (HMAC-SHA256 via `@noble/hashes`, 6 digits, 300 s windows) -- live codes.
- [x] `packages/core/src/{registry/types.ts,detect/extract.ts,oracle.ts}` -- schema, `comunicado` detector/entity, live-code branch with an injected secret (`verifyInput`/`analyzeInput` accept options `{sessionSecret?}`) -- integration.
- [x] `registry/registro.json` + `registro.sig.json` -- 2 assessores and 3 comunicados (e.g. "Aurora nunca cobra taxa para liberar resgates", "Novo canal oficial de atendimento", "Calendário de resgates de dezembro"); version 2; re-signed -- data.
- [x] `apps/web/app/api/sessao/route.ts` (GET `?assessor=id` → `{codigo, validoAte, assessor}`) + `apps/web/app/assessor/page.tsx` (demo app: choose assessor, big code, countdown, "leia este código ao cliente") -- assessor side.
- [x] `apps/web/app/api/verificar/route.ts` -- pass `PEGAFRAUDE_SESSION_SECRET` -- wiring.
- [x] `apps/web/app/protocolo/page.tsx` -- "Isto é oficial?": 3 steps (1. não clique, digite pegafraude…; 2. cole no verificador; 3. na ligação, peça o código de sessão e confira), "a Aurora nunca pede" list (senha, 12 palavras, taxa de liberação, Pix para pessoa física, instalar app por link), how the seal works, links to `/verificar`, `/assessor`, `/oficial`. Lina pose "explicando" -- investor protocol.
- [x] `apps/web/app/comunicados/page.tsx` -- list of official communications from the verified registry with the seal block (id + "confira em pegafraude…/verificar?c=ID"). `/verificar?c=` pre-fills and auto-verifies -- seals.
- [x] `apps/web/app/incidente/page.tsx` + `docs/roteiro-30-min.md` -- runbook: roles (comandante do incidente, comunicação, técnico, jurídico), timeline 0–5 / 5–15 / 15–30 with an interactive checklist (client-side only), templates (alerta no site e redes com código de sessão, pedido de takedown ao registrador e à plataforma, aviso ao banco do Pix suspeito, mensagem a investidores afetados, boletim de ocorrência), evidence-preservation list, "como o PegaFraude ajuda em cada passo" -- company response.
- [x] `packages/core/test/{session,protocolo}.test.ts` -- every matrix row with a fixed secret and fake time -- proof.
- [ ] `.env.example`, `README.md`, nav links (Protocolo, Comunicados, Incidente, App do assessor) -- docs and navigation.

**Acceptance Criteria:**
- Given the deployed demo, when an evaluator opens `/assessor`, copies the code and pastes it into `/verificar`, then they see `OFICIAL` with the assessor's name. No login or install is needed.
- Given `/comunicados`, when the seal id of a communication is checked, then the official text appears. A fake id says it is not in the registry.
- Given `/incidente`, then the 30-minute runbook with templates is readable on a phone.

## Verification

**Commands:**
- `pnpm test && pnpm typecheck && pnpm build` -- expected: all pass.
- `pnpm licenses list --prod` -- expected: no copyleft.
