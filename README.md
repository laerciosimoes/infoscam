# InfoScam

**Transformar a confiança digital em algo verificável.**

O **InfoScam** (evolução e rebranding unificado do projeto no Hacklab GLINA 2026 · Desafio 10) ajuda o investidor a conferir, em segundos, se um link, CNPJ, chave Pix, carteira, código de sessão, comunicado, transação ou mensagem inteira é **oficial**, comparando com um registro oficial assinado digitalmente (`Ed25519` v3 com **revogação efetiva** e **proteção anti-rollback**). Também protege a infraestrutura off-chain que escreve na blockchain contra abusos e vulnerabilidades comuns.

A demo abre direto no navegador, **sem baixar nada e sem exigir login ou cadastro** (conformidade estrita com o item `9.2-A(a)/(d)` do Edital), oferecendo ainda um seletor de perfil demo em 1 clique no cabeçalho (`Investidor`, `Assessor`, `Analista SOC`).

> **Todos os dados são fictícios.** A empresa "Aurora Investimentos S.A. (fictícia)", os domínios `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos, mas inventado), as chaves Pix, as carteiras/contratos (estilo Sepolia testnet), os códigos de sessão e os dados do laboratório (`Aurora Ledger Bridge`) existem apenas para a demonstração.

## Três momentos, cinco módulos + Security Lab

| Momento | Pergunta | Módulos | Páginas |
|---|---|---|---|
| **Antes de confiar** | A mensagem, o link ou a carteira são reconhecidos pela instituição? Existem indícios de golpe? | InfoScam Trust, Shield, Guardian | `/oficial`, `/comunicados`; `/verificar`, `/investigacao`, `/protocolo`, `/assessor` |
| **Antes de autorizar** | O que acontecerá com meu dinheiro e meus ativos se eu confirmar esta transação? | InfoScam SafeSign, Guardian | `/carteira` |
| **Antes de registrar** | O sistema que escreve na blockchain tem controles capazes de impedir operações indevidas? | InfoScam Sentinel & Security Lab | `/sentinel`, `/laboratorio`, `/incidente` |

## Principais capacidades entregues

- **InfoScam Trust (`/oficial`, `/comunicados`, `GET /api/registro`):**
  - Registro oficial v3 assinado com Ed25519 (`is-demo-2026-12`), chave pública e versão mínima fixadas no código (`PINNED_MIN_VERSION = 3` contra ataques de rollback).
  - Lista explícita `revoked[]`: domínios, chaves Pix, carteiras ou comunicados revogados são imediatamente bloqueados (`NAO_RECONHECIDO` + risco `perigo`).
  - `/api/registro` servido com `Cache-Control: no-store, max-age=0, must-revalidate` para que revogações não fiquem presas em cache.
  - Simulador interativo de falhas no navegador em `/oficial` (assinatura adulterada, registro vencido, rollback de versão antiga).
  - Chave de assinatura vazada: os `kid` listados em `REVOKED_KIDS` (`packages/core/src/registry/public-key.ts`) dão `revoked_key` antes mesmo de conferir a assinatura, e o registro vira `NAO_FOI_POSSIVEL_CONFIRMAR`. O `kid` `pf-demo-2026-10-vazada` é fictício e existe só para a demonstração e os testes.
  - `/oficial` também lembra, no navegador, a maior versão que já conferiu: uma versão menor depois disso (cache velho ou reenvio de um registro anterior à revogação) é recusada como rollback, mesmo acima de `PINNED_MIN_VERSION`.
- **InfoScam Shield (`/verificar`, `/investigacao`, `/protocolo`, `/assessor`):**
  - Verificador unificado com regras decisivas e cruzamento de **CNPJ declarado x destinatário real do Pix** em `/investigacao` com laudo verificável por SHA-256.
  - **Denúncia pelo investidor (RF6):** botão *"Reportar suspeita à equipe"* em `/verificar`, `/investigacao` e `/carteira` chamando `POST /api/denunciar`, mascarando PII (LGPD), gerando protocolo `DEN-*` e abrindo caso no Sentinel.
  - Códigos TOTP ao vivo `IS-XXXXXX` (aceitando também legado `PF-XXXXXX`).
  - "Não reconhecido neste registro" não é "golpe comprovado": o verificador diz para confirmar pelo canal oficial e mostra a versão e a validade do registro conferido.
  - `/metricas` mostra à parte os casos em que o motor **erra hoje** (`fixtures/casos/dificeis/`), cada um com a consequência para quem usa; `/protocolo` aponta para os fascículos de golpes e autenticação da Cartilha do CERT.br.
- **InfoScam SafeSign (`/carteira`):**
  - Decodificador ABI / EIP-712 (ERC-20, ERC-721/1155, EIP-2612, Permit2) com simulação de saldos e permissões antes/depois em carteira fictícia.
- **InfoScam Sentinel (`/sentinel`, `/incidente`):**
  - Rate limiting por IP e global por rota, log encadeado por SHA-256 com dados mascarados, **isolamento de simulações em buffer separado (`AUD-005`)** para não expulsar evidências reais, e roteiro interativo dos primeiros 30 minutos (`/incidente` ↔ `docs/roteiro-30-min.md`).
- **InfoScam Security Lab (`/laboratorio`, `packages/security-lab`, `docs/relatorio-laboratorio.md`):**
  - Entrega completa da **Fase 3 (D-10)** conforme comunicado da Organização: cópia isolada do sistema off-chain **Aurora Ledger Bridge** em versões **vulnerável** vs. **corrigida (`hardened`)**, reproduzindo e corrigindo **6 vulnerabilidades reais (`LAB-01` a `LAB-06`)** mapeadas ao **OWASP ASVS 5.0**, com suíte Vitest antes/depois e execução ao vivo no navegador.
  - Complemento com aplicação real de terceiros: **OWASP Juice Shop v19.2.1** (MIT), só em `127.0.0.1`, com o digest da imagem fixado. Quatro falhas exploradas na versão original e bloqueadas na corrigida (`lab/patches/`): cesta de outra pessoa (IDOR), SQL injection no login, sessão sem prazo e token sem assinatura aceito, chave privada do JWT no código. `pnpm lab` (precisa de Docker) sobe as duas versões, roda o mesmo teste nas duas e grava [`docs/laboratorio-resultados.md`](docs/laboratorio-resultados.md). Documentação em [`docs/laboratorio.md`](docs/laboratorio.md).

## Acesso rápido, perfis demo e Clerk opcional

- Por padrão, todas as telas e APIs de demonstração funcionam imediatamente no navegador **sem necessidade de configurar chaves do Clerk** ou criar contas.
- O cabeçalho exibe o seletor de perfil demo em 1 clique (`Investidor`, `Assessor`, `Analista SOC`) via `GET /api/demo?papel=...`, que grava um cookie `HttpOnly` local e permite testar a matriz RBAC (`packages/core/src/acesso.ts`).
- Opcionalmente, caso `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` e `INFOSCAM_REQUIRE_LOGIN=1` sejam definidos em produção, o middleware ativa autenticação estrita via Clerk.

## Rodando localmente

Requisitos: Node.js `>= 20.12` e `pnpm@10.14.0` (ou via `npx pnpm@10.14.0`).

```bash
pnpm install
pnpm gen-roteiro   # atualiza docs/roteiro-30-min.md
pnpm gen-metricas  # atualiza apps/web/app/metricas/metricas.json
pnpm gen-lab       # gera apps/web/app/laboratorio/lab-evidencias.json e docs/relatorio-laboratorio.md
pnpm test          # executa toda a suíte (core + security-lab)
pnpm typecheck     # verificação de tipos em todo o monorepo
pnpm build         # build de produção do Next.js (funciona sem chaves do Clerk)
pnpm dev           # inicia em http://localhost:3000
pnpm lab           # laboratório com OWASP Juice Shop (Docker): antes em :3001, depois em :3002
```

## Assinando o registro

A chave privada **nunca** é commitada. Ela entra apenas pela variável `INFOSCAM_SIGNING_KEY` (ou legado `PEGAFRAUDE_SIGNING_KEY`, hex, 32 bytes):

```bash
pnpm gen-keypair
# Atualize PINNED_KID / PINNED_PUBLIC_KEY_HEX em packages/core/src/registry/public-key.ts
# Passe INFOSCAM_SIGNING_KEY no ambiente e execute:
pnpm sign-registry
```

**Se a chave privada vazar** (roteiro também em `/incidente`):

1. `pnpm gen-keypair` gera um par novo; troque `PINNED_KID` e `PINNED_PUBLIC_KEY_HEX` em `packages/core/src/registry/public-key.ts` e mova o `kid` antigo para `REVOKED_KIDS`.
2. Aumente `version` (e `PINNED_MIN_VERSION`), ajuste `issued_at`/`valid_until`, reassine com a chave nova e publique.
3. Daí em diante, qualquer registro assinado com a chave vazada (inclusive um forjado pelo atacante) dá `revoked_key` → `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca `OFICIAL`. Guarde a chave nova num cofre de segredos (na Vercel, variável de ambiente sensível; fora da demo, um KMS/HSM) e nunca no repositório.

## Documentação e Auditoria

- [Auditoria da Auditoria e Diagnóstico Ponta a Ponta](docs/auditoria-da-auditoria.md)
- [Relatório do Laboratório de Segurança (Fase 3)](docs/relatorio-laboratorio.md)
- [Laboratório com OWASP Juice Shop](docs/laboratorio.md) e [último resultado antes/depois](docs/laboratorio-resultados.md)
- [Roteiro de Resposta a Incidentes (30 min)](docs/roteiro-30-min.md)
- [Teste de Carga](docs/carga.md)
- [Roteiro do Vídeo Pitch (3 min)](docs/roteiro-video-3min.md)

## Licenças

Código do projeto licenciado sob **MIT** (veja o arquivo [`LICENSE`](LICENSE) na raiz). Dependências de produção exclusivamente sob licenças permissivas (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `ISC`, `0BSD`, `Unlicense`), sem dependências `copyleft` (`GPL`/`LGPL`/`AGPL`). O pacote opcional `sharp` do Next.js (binários `libvips` LGPL) é explicitamente ignorado em `pnpm-workspace.yaml`. As pastas `.claude/` e `_bmad/` contêm exclusivamente definições auxiliares de fluxo de desenvolvimento utilizadas durante a construção e não integram o bundle ou runtime da aplicação.

## Declaração de uso de IA

**O produto não usa IA em tempo de execução.** Nenhum veredito, classificação de risco ou frase da Lina depende de chamada a LLM: todos os vereditos saem do registro assinado Ed25519 e de regras determinísticas, e as orientações da Lina (`packages/core/src/lina/templates.ts`) vêm de templates fixos e testados.

**Ferramentas de IA usadas para construir e auditar o projeto:**

- **Claude Code / BMad Method** (etapas iniciais na base `pegafraude`): apoio na criação do núcleo de análise, motor de risco, decodificador de transações, Sentinel e interface inicial.
- **Claude Code:** laboratório complementar com OWASP Juice Shop (`lab/`, `scripts/lab.ts`), recusa de chave revogada (`REVOKED_KIDS`), memória de versão em `/oficial`, casos difíceis em `/metricas` e referências do CERT.br em `/protocolo`.
- **ChatGPT (OpenAI):** apoio inicial de pesquisa sobre o desafio e primeira auditoria estática (`auditoria.pdf`).
- **Google Antigravity / Gemini:** auditoria técnica aprofundada (*auditoria da auditoria*), identificação e correção de riscos de conformidade com o Edital (acesso sem bloqueio de login, `LICENSE`, casos-limite em métricas), rebranding completo para **InfoScam**, implementação de revogação e anti-rollback no registro v3, implementação do fluxo de denúncia (`RF6`), isolamento de simulação no Sentinel e construção do **InfoScam Security Lab (`packages/security-lab`)** com testes automatizados antes/depois.
