---
title: 'Wallet pre-sign check: transaction decoder, simulation, risk and Lina summary'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '355a589d09f2cd4bcc521df509049c49ab895114'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/docs/arquitetura-inicial.html'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-analisadores-risco.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The wallet shows hex and technical fields, not what will actually happen. An investor on a convincing site can sign an unlimited `approve`, a `setApprovalForAll` or an off-chain `permit` that hands over their assets. D-10 asks to decode a fictional transaction, classify its risk and show in plain Portuguese what leaves the wallet, to whom and why.

**Approach:** Add a pure core module. It decodes an EVM call (`to`, `data`, `value`) or EIP-712 typed data (permit). It names the contract and counterparties from the signed registry and a fictional token list, and simulates the effect on a fictional test wallet (balances and allowances before/after). It scores risk with the existing engine (carteira group plus decisive rules) and writes a 1–2 sentence Lina summary. Expose it via `POST /api/transacao/decodificar` and a `/carteira` "antes de assinar" page with a built-in test wallet and example transactions. Nothing to install, no real wallet.

## Boundaries & Constraints

**Always:**
- Regra 2: an approval (unlimited or ≥ balance, ERC-20 `approve`/`increaseAllowance`, EIP-2612 `permit`, Permit2) for a spender not in the registry → `perigo`, always. `setApprovalForAll(operator, true)` for an operator not in the registry → `perigo`, always.
- Unknown function selector or undecodable data → at least `atencao` ("não foi possível entender esta transação"), never `baixo`.
- Interaction with an official registry contract, with a recipient/spender in the registry and an amount within the stated expectation → `baixo`, with motivo "operação com contrato oficial".
- Lina states what leaves, to whom, and the permission granted, in 1–2 sentences, e.g. "Esta transação daria a 0x9f…c1 acesso a TODO o seu saldo de USDC, para sempre. A Aurora nunca pede isso."
- Simulation is deterministic over fixture state (no RPC, no chain). It shows before/after for every affected token balance and allowance or operator approval.
- Address comparison is case-insensitive. Amounts use bigint and token decimals. "Ilimitado" means ≥ 2^255 or MAX_UINT256.
- Public response never contains a numeric score. Input is validated with zod (hex, length ≤ 20,000 chars).
- `viem` (MIT) is pinned to a release published at least 14 days before 2026-11-28 (check `npm view viem time`). It is used for ABI decoding and typed-data parsing only.

**Never:**
- Connecting a real wallet, signing, broadcasting, calling an RPC or touching any real chain or third-party system.
- Changing or re-signing the registry.
- An LLM for summaries.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Official purchase | AURX contract `transfer(Resgates Aurora, 100 AURX)` | function, params, contract "Token AURX (teste)"; AURX −100; `baixo` | N/A |
| Unlimited approve to unknown | USDC `approve(0x9f…c1, MAX_UINT256)` | allowance 0 → ilimitado; `perigo` (Regra 2); Lina "acesso a TODO o seu saldo de USDC" | N/A |
| Bounded approve to official | AURX `approve(Resgates Aurora, 50)` | `baixo` or `atencao` (never `perigo`) | N/A |
| NFT operator | `setApprovalForAll(0xbad…, true)` on a collection | all NFTs of the collection become movable; `perigo` | N/A |
| Revoke | `approve(x, 0)` or `setApprovalForAll(x, false)` | shown as removing permission; `baixo` | N/A |
| Transfer to unknown | USDC `transfer(0x1234…, 500)` | USDC −500 to unknown address; `atencao` | N/A |
| Permit signature | EIP-712 `Permit{spender: unknown, value: MAX}` | "assinatura fora da rede, sem taxa e sem aviso"; `perigo` | invalid typed data → 400 |
| Native value | `value` > 0 to unknown EOA, empty data | ETH −value; `atencao` | N/A |
| Unknown selector | `data = 0xdeadbeef…` | `atencao`; motivo "função desconhecida" | N/A |
| Malformed input | non-hex data, odd length, bad address | 400 with Portuguese message | zod → 400 |
| Exceeds balance | transfer amount > fixture balance | simulation flags "saldo insuficiente; a transação falharia" | N/A |

</frozen-after-approval>

## Code Map

- `packages/core/src/risk/engine.ts` -- `SIGNALS` table (has a `carteira` group with cap 15), `scoreSignals`, `RANK`. Add wallet signals here with decisive floors; do not change existing weights.
- `packages/core/src/registry/{types.ts,verify.ts}` -- `wallets`/`contracts` entries `{network,address,label}`. Use `verifyRegistry`. An untrusted registry means "nothing is official", so every counterparty counts as unknown (fail-closed).
- `packages/core/src/lina/templates.ts` -- existing tone and "Motivo principal" framing. Add a wallet situation.
- `packages/core/src/analyzers/brand.ts` -- `deriveBrand` for the company display name in Lina.
- `fixtures/world/` -- add `tokens.json` (fictional USDC-test, AURX at the registry address, an NFT collection) and `wallet.json` (test wallet address, balances, existing allowances).
- `apps/web/app/verificar/verifier.tsx`, `globals.css` -- reuse chip/card styles and the response validation pattern.

## Tasks & Acceptance

**Execution:**
- [x] `packages/core/src/wallet/{abis.ts,decode.ts}` -- selectors/ABIs for ERC-20 (transfer, transferFrom, approve, increaseAllowance), ERC-721/1155 (setApprovalForAll, safeTransferFrom, transferFrom), Permit2 approve; EIP-712 Permit/PermitSingle parsing → `{kind, funcao, parametros, contrato}` -- decoding.
- [x] `packages/core/src/wallet/simulate.ts` -- apply the decoded effect to the fixture wallet state → before/after rows `{ativo, antes, depois, tipo: saldo|permissao|operador}` plus a "falharia" flag -- simulation.
- [x] `packages/core/src/wallet/assess.ts` + engine signals (`carteira_aprovacao_ilimitada`, `carteira_operador_nft`, `carteira_permit`, `carteira_destino_desconhecido`, `carteira_funcao_desconhecida`, `carteira_contrato_oficial`) -- risk with Regra 2 floors -- classification.
- [x] `packages/core/src/lina/templates.ts` -- `linaTransacao()` 1–2 sentences per kind -- human summary.
- [x] `packages/core/test/wallet.test.ts` -- every matrix row, MAX/≥2^255 boundary, checksum/case handling, decimals formatting -- proof.
- [x] `fixtures/casos/transacoes/{legitimas,maliciosas}/*.json` (≥ 4 each) + extend `casos.test.ts` -- band asserted per case -- case set.
- [x] `apps/web/app/api/transacao/decodificar/route.ts` -- zod body `{rede, para, data, valor?} | {typedData}` → public assessment -- API.
- [x] `apps/web/app/carteira/page.tsx` + client component -- test wallet card (address and balances), example buttons (official purchase, unlimited approve, NFT operator, permit, transfer to unknown, unknown function, revoke), a raw input area (to/data/value or typed-data JSON), result: function + params + contract, before/after table, risk chip, Lina box. Link it from the header and home -- demo.
- [x] `README.md` -- wallet section: what is decoded, Regra 2, fixture wallet, how to test -- docs.

**Acceptance Criteria:**
- Given the deployed demo, when an evaluator opens `/carteira` and clicks "Aprovação ilimitada", then they see the decoded function, the allowance changing from 0 to "ilimitado", `PERIGO`, and the Lina sentence, with no login or install.
- Given any request, when `/api/transacao/decodificar` responds, then no numeric score is present.
- Given `pnpm test`, then all wallet cases pass and the case-set metrics include transactions.

## Design Notes

Decode by 4-byte selector first. For known selectors, use viem `decodeFunctionData` with a minimal ABI. Typed data is recognized by `primaryType` (`Permit`, `PermitSingle`, `PermitBatch`) and its domain `verifyingContract`. Display amounts with `formatUnits` and token decimals. Show "ilimitado" instead of a 78-digit number. Lina example for an unlimited approve: "Pare um instante. Esta transação daria a 0x9f…c1 acesso a TODO o seu saldo de USDC, para sempre. A Aurora nunca pede isso; confirme pelo canal oficial antes de assinar."

## Verification

**Commands:**
- `pnpm test` -- expected: all pass, case-set metrics include transactions.
- `pnpm typecheck && pnpm build` -- expected: success.
- `pnpm licenses list --prod` -- expected: no copyleft.
