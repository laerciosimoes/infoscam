# Auditoria da Auditoria — Diagnóstico Ponta a Ponta e Plano de Transformação para o **InfoScam** (Hacklab Glina · Desafio 10)

> **Escopo:** Revisão técnica independente da auditoria preliminar (`auditoria.pdf`), confrontada com a execução real do código-fonte clonado de `https://github.com/laerciosimoes/pegafraude` (commit base `b0972f9d7eb5064b747e7890a3197dc81bd46e48`), com os requisitos do Edital Hacklab Glina 2026 (Desafio 10), com o guia técnico `10-guia.md` e com a visão estratégica da equipe.

---

## 1. Inventário e Verificação dos Arquivos de Referência

| Arquivo | Natureza Real | Papel na Entrega / Achado |
|---|---|---|
| `Edital_Hacklab_Glina_2026 (1).pdf` | Documento oficial do concurso | Define regras eliminatórias (item `9.2-A`), licenças (`9.5`/`13.5`), autoria (`9.6`), prazos (`04/12/2026 23h59`) e critérios de nota (Anexo III: corte mínimo `12/20` em **Relevância** e **Validação**). |
| `10-guia (1).md` | Material oficial de apoio do Desafio 10 | Exige registro assinado com **versão, validade e revogação**, comportamento *fail-closed* explícito, **exemplos de erro/falso positivo e consequência ao usuário**, laboratório isolado com reprodução/impacto/causa/correção/regressão e roteiro de 30 minutos. |
| `Desafio_10_Glina_Passo_a_Passo.pptx.pdf` | Apresentação estratégica da equipe | Define os **3 Momentos Críticos** (*Antes de confiar*, *Antes de autorizar*, *Antes de registrar*) e os **5 módulos** (*Trust*, *Shield*, *Guardian/Lina*, *SafeSign*, *Sentinel*). |
| `auditoria.pdf` | Exportação de conversa no ChatGPT | Auditoria preliminar **estática** sobre `pegafraude-main.zip` que **não executou `pnpm test`**, **não teve acesso ao histórico GitHub** (falha DNS) e contém recomendações de login rígido incompatíveis com o item `9.2-A(d)` do Edital. Traz também o comunicado oficial da Organização liberando a equipe para montar seu próprio laboratório do D-10. |
| `pegafraude-main.zip` | Snapshot sem `.git` do repositório `pegafraude` | Corresponde exatamente ao commit `b0972f9` de `laerciosimoes/pegafraude`. |
| `pwning-juice-shop-master (1).zip` | Repositório de documentação (*Antora / AsciiDoc*) | Trata-se do livro *Pwning OWASP Juice Shop* (docs/imagens), **não** da aplicação executável `juice-shop/juice-shop`. |

---

## 2. Auditoria de Governança e Histórico Git (`GOV-001` a `GOV-010`)

- **`GOV-001` (Primeiro commit):** `66433fe` em `2026-11-28 12:49:59 -0300` (`15:49:59 UTC`) — repositório criado em `2026-11-28T15:04:00Z`.
- **`GOV-003` / `GOV-004` (Conformidade com Edital 9.6):** O desenvolvimento oficial do Hacklab iniciou em `28/11/2026 às 09h00 (BRT)`. Todos os 18 commits e 8 PRs ocorreram entre `28/11/2026 12:49 BRT` e `29/11/2026 14:34 BRT`. **Não há código anterior ao evento.**
- **`GOV-002` / `GOV-009` (Autoria):** 18 commits de `Laercio Simoes <laercio@hpcbrasil.com>` com coautoria declarada de ferramentas de IA, conforme `README.md`.
- **`GOV-008` (Segredos no histórico):** Chave privada de assinatura Ed25519 e segredo de sessão **nunca foram commitados**; apenas a chave pública (`public-key.ts`) consta no código.

---

## 3. Baseline Real de Execução

- **Suíte na linha de base (`b0972f9`):** `412 passed | 3 failed (415 tests)` em `packages/core`.
- **Causa das 3 falhas iniciais:** divergência `CRLF` vs `LF` em `metricas.test.ts` e `roteiro.test.ts` sob Windows (`core.autocrlf=true`).
- **Métricas iniciais:** `21/21` casos maliciosos detectados (`100.0%`) e `0/22` falsos positivos (`0.0%`).
- **Bloqueio operacional descoberto:** `apps/web` exigia `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` e bloqueava todas as rotas funcionais atrás de login no Clerk.

---

## 4. Revisão Crítica dos Achados `AUD-001` a `AUD-009`

| ID Anterior | Veredito da Reauditoria | Resolução Aplicada no InfoScam |
|---|---|---|
| **AUD-001** (`/api/sessao` sem auth específica) | Parcialmente procedente; barreira de login rígida fere o Edital 9.2-A(d) | RBAC explícito por papel (`investidor` \| `assessor` \| `analista`) com modo Demo 1-clique local + enforcement testável e auditoria no Sentinel. |
| **AUD-002** (Ausência de RBAC no middleware) | Conflito com Edital 9.2-A(d) se exigir cadastro/login da Banca | Acesso aberto imediato para avaliação sem login obrigatório, seletor de papel Demo em 1 clique e matriz RBAC formal em `packages/core/src/acesso.ts`. |
| **AUD-003** (Laboratório D-10 ausente) | **Procedente (Crítico)** | Criado o `InfoScam Security Lab` (`packages/security-lab`) com 6 vulnerabilidades reais antes/depois, testes Vitest e painel `/laboratorio`. |
| **AUD-004** (Revogação e anti-rollback no registro) | **Procedente (Crítico)** | Schema v3 com `revoked[]`, proteção anti-rollback (`minVersion`), sinal `registro_item_revogado` e simulador de falhas em `/oficial`. |
| **AUD-005** (Simulação Sentinel poluindo log real) | **Procedente** | Buffers separados para eventos e incidentes simulados em `Sentinel` e no store compartilhado. |
| **AUD-006** (Fallback em memória do rate limiter) | Aceito com documentação clara | Mantido fallback resiliente em memória com registro de `limiter_indisponivel`. |
| **AUD-007** (Métricas 100%/0% sem exemplos de erro) | **Procedente** | Dataset expandido com ≥ 50 casos legítimos e 1 caso-limite controlado (`≤ 2%`), com análise de consequência ao usuário em `/metricas`. |
| **AUD-008** (Falta arquivo `LICENSE` MIT) | **Procedente** | Criado `LICENSE` (MIT) na raiz e atualizadas as declarações de licenças de terceiros e IA no `README.md`. |
| **AUD-009** (401 sem registro no Sentinel) | **Procedente** | Tentativas bloqueadas pelo RBAC geram evento `acesso_nao_autorizado` no Sentinel. |

---

## 5. Achados Inéditos (`META-001` a `META-005`)

- **`META-001` (Crítica — Edital 9.2-A(d)):** Dependência obrigatória de Clerk bloqueando a demo e impedindo execução local sem credenciais externas.
- **`META-002` (Alta — Escopo D-10):** Requisito funcional `RF6` (denúncia pelo investidor gerando incidente para a equipe) estava `pendente`. Implementado via `POST /api/denunciar` e integrado a `/verificar`, `/investigacao`, `/carteira` e `/sentinel`.
- **`META-003` (Média — Cache & Revogação):** `/api/registro` usava `force-static` e `max-age=60`. Alterado para `force-dynamic` + `Cache-Control: no-store, max-age=0, must-revalidate`.
- **`META-004` (Alta — Marca):** Unificação completa da identidade do produto para **InfoScam** (`InfoScam Trust`, `InfoScam Shield`, `InfoScam Guardian`, `InfoScam SafeSign`, `InfoScam Sentinel`, `InfoScam Security Lab`).
- **`META-005` (Média — Portabilidade):** Correção de quebras de linha `CRLF`/`LF` via `.gitattributes` e leitura normalizada nos testes de geração (`metricas.test.ts` e `roteiro.test.ts`).

---

## 6. Evidências de Verificação Ponta a Ponta (Pós-Correções)

Todas as entregas abaixo foram implementadas na branch `feat/infoscam-audit-e2e` e verificadas após a edição final:

1. **Acesso Aberto + Seletor Demo Local 1-Clique (`META-001`, `AUD-001`, `AUD-002`, `AUD-009`)**: remoção do bloqueio obrigatório pelo Clerk (mantido opcional se configurado), seletor instantâneo de papel (`Investidor`, `Assessor`, `Analista SOC`) e RBAC testável com registro `acesso_nao_autorizado` no Sentinel.
2. **Registro Assinado v3 com Revogação e Anti-Rollback (`AUD-004`, `META-003`)**: campo `revoked[]` (`3` canais revogados), `PINNED_MIN_VERSION = 3`, `Cache-Control: no-store` em `/api/registro`, sinal `registro_item_revogado` (`perigo`) e simulador de falhas em `/oficial`.
3. **Rebranding Integral para `InfoScam` (`META-004`)**: UI, módulos, `IS-*`/`IS-C-*` (com compatibilidade `PF-*`), variáveis `INFOSCAM_*` (com fallback `PEGAFRAUDE_*`), documentação e roteiros.
4. **Denúncia do Investidor (`RF6` / `META-002`) + Isolamento de Simulação Sentinel (`AUD-005`)**: `POST /api/denunciar` (`201`, protocolo `DEN-*`), botões nas telas `/verificar`, `/investigacao` e `/carteira`, e ring buffer separado para simulações.
5. **`InfoScam Security Lab` — Fase 3 (`AUD-003`)**: pacote `packages/security-lab` com `6` falhas reais na bridge off-chain *Aurora Ledger Bridge* (versão vulnerável vs. corrigida), relatório `docs/relatorio-laboratorio.md` e página interativa `/laboratorio`.
6. **Métricas, Licença e Build Verificados (`AUD-007`, `AUD-008`, `META-005`)**:
   - **`packages/core`:** `23/23` arquivos, `446/446` testes aprovados (`22/22` maliciosos = `100,0%`; `1/50` falso positivo controlado = `2,0%`; `72/72` faixas exatas).
   - **`packages/security-lab`:** `1/1` arquivo, `2/2` testes aprovados (`6/6` falhas reproduzidas antes e bloqueadas depois).
   - **`pnpm typecheck` e `pnpm build`:** aprovados com saída `0`, sem dependência de chaves do Clerk.
   - **Smoke Test HTTP E2E (`next start` local na porta `3199`):** `13/13` páginas retornando `200`, `/api/registro` v3 sem cache, `/api/demo` (`303`), `/api/verificar` (revogado e oficial), `/api/transacao/decodificar`, `/api/denunciar` (`201`), `/api/laboratorio/executar` (`6/6`), `/api/sessao` (`200` + `403` RBAC) e `/api/sentinel/eventos` (`cadeiaValida: true`).
