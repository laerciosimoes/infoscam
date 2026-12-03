# InfoScam

**Transformar a confiança digital em algo verificável.**

**Demonstração pública:** https://infoscam.vercel.app (abre direto no navegador, sem instalação nem cadastro).

O **InfoScam** é uma plataforma de verificação criptográfica de canais, análise determinística de risco antifraude e proteção de infraestrutura off-chain para operações financeiras e ativos digitais. O sistema permite confirmar, em segundos, se um link, CNPJ, chave Pix, endereço de carteira, código de sessão, comunicado oficial ou transação Web3 é autêntico e autorizado, comparando cada elemento com um registro institucional assinado digitalmente (`Ed25519` v3 com revogação ativa e proteção anti-rollback).

> **Ambiente de demonstração com dados sintéticos:** A instituição **Aurora Investimentos S.A.**, os domínios `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos para teste), as chaves Pix, os endereços de carteira/contrato (estilo Sepolia testnet), os códigos de sessão e o serviço **Aurora Ledger Bridge** existem exclusivamente para simulação local e demonstração funcional.

## Arquitetura funcional

O fluxo de defesa é estruturado em três momentos operacionais e cinco módulos integrados, complementados pelo laboratório isolado de segurança:

| Momento operacional | Pergunta respondida | Módulos | Rotas principais |
|---|---|---|---|
| **Antes de confiar** | O canal, link, CNPJ, Pix ou atendente pertence à instituição? Há sinais de fraude? | InfoScam Trust, Shield, Guardian | `/oficial`, `/comunicados`, `/verificar`, `/investigacao`, `/protocolo`, `/assessor` |
| **Antes de autorizar** | Qual será o impacto real no saldo e nas permissões da carteira ao assinar? | InfoScam SafeSign, Guardian | `/carteira` |
| **Antes de registrar** | A API e o backend off-chain bloqueiam abuso, escalada de privilégio e vazamentos? | InfoScam Sentinel, Security Lab | `/sentinel`, `/laboratorio`, `/incidente` |

## Capacidades técnicas por módulo

- **InfoScam Trust (`/oficial`, `/comunicados`, `GET /api/registro`):**
  - Registro oficial schema `v3` assinado em Ed25519 (`kid: is-demo-2026-12`), com chave pública e versão mínima fixadas no código (`PINNED_MIN_VERSION = 3`) para impedir ataques de rollback.
  - Lista de revogação explícita (`revoked[]`) que invalida imediatamente domínios, chaves Pix, carteiras ou comunicados descomissionados (`NAO_RECONHECIDO` com classificação `perigo`).
  - Distribuição via `/api/registro` com cabeçalho `Cache-Control: no-store, max-age=0, must-revalidate`, evitando propagação de estado revogado em cache, além de simulador de falhas criptográficas no navegador (`/oficial`).
  - Chave de assinatura vazada: registros assinados por um `kid` listado em `REVOKED_KIDS` são recusados (`revoked_key`) antes mesmo da conferência da assinatura. O `kid` `pf-demo-2026-10-vazada` é fictício e existe só para demonstração e testes. `/oficial` também memoriza no navegador a maior versão já conferida e recusa versões anteriores (cache desatualizado ou reenvio de registro anterior a uma revogação).
- **InfoScam Shield (`/verificar`, `/investigacao`, `/protocolo`, `/assessor`):**
  - Motor determinístico de verificação de links, domínios (detecção de homóglifos e imitação de marca), CNPJ, chaves Pix, BR Code EMV, carteiras e comunicados oficiais (`IS-C-*`), além de cruzamento entre CNPJ declarado e favorecido real do Pix (`/investigacao`) com emissão de laudo verificável por SHA-256 canônico.
  - Fluxo de abertura de incidente pelo investidor (`POST /api/denunciar`) a partir de `/verificar`, `/investigacao` e `/carteira`, com geração de protocolo `DEN-*`, mascaramento de PII (LGPD) e registro no Sentinel.
  - Geração e conferência de códigos temporários TOTP (`IS-XXXXXX`) em `/assessor` para mitigação de golpes de engenharia social e voz clonada.
  - **Consultas reais:** links e CNPJs fora do mundo da demo são consultados de verdade, com timeout de 3 s e cache de 6 h: data de registro do domínio por RDAP (`rdap.registro.br` para `.br`, `rdap.org` para os demais) e situação, data de abertura e CNAE na Receita pela BrasilAPI, com a OpenCNPJ como fonte de reserva. Se a fonte cair, o resultado diz "não foi possível consultar" e nunca vira "oficial". Os domínios `.example` e os CNPJs da Aurora continuam vindo de `fixtures/world/`, para a demo ser reproduzível. `INFOSCAM_LIVE_LOOKUPS=0` desliga as consultas externas.
  - **Marcas reais imitadas:** domínios que usam o nome de bancos, carteiras e serviços muito imitados em golpes no Brasil (Itaú, Bradesco, Nubank, Caixa, Banco do Brasil, Santander, gov.br, Correios e outros, em `packages/core/src/analyzers/known-brands.ts`) sem ser deles recebem o sinal "usa o nome … num domínio que não é da marca". A lista não torna nada oficial; só o registro assinado faz isso.
  - "Não reconhecido neste registro" não equivale a golpe comprovado: o verificador orienta a confirmar pelo canal oficial e exibe a versão e a validade do registro conferido. `/metricas` publica à parte os casos em que o motor ainda erra (`fixtures/casos/dificeis/`), com a consequência de cada erro para o usuário, e `/protocolo` aponta para os fascículos da Cartilha de Segurança do CERT.br.
- **InfoScam Guardian (`packages/core/src/lina`):**
  - Camada de explicabilidade determinística (**Lina**), que traduz vereditos técnicos e simulações de risco para português claro com base em templates fixos e verificáveis.
- **InfoScam SafeSign (`/carteira`, `POST /api/transacao/decodificar`):**
  - Decodificador de transações EVM e assinaturas tipadas EIP-712 (`approve`, `transfer`, `setApprovalForAll`, EIP-2612 `permit` e `Permit2`) com simulação de impacto antes/depois sobre saldos e permissões.
  - **Carteira real (só leitura):** com o endereço público da carteira (`"carteira": "0x…"`) e a rede (`ethereum`, `base`, `polygon`, `arbitrum` ou `sepolia`), o servidor lê de um RPC público, num único bloco, o saldo nativo, o tipo dos contratos envolvidos (ERC-20, ERC-721 por ERC-165, ERC-1155, Permit2), símbolo e decimais, os saldos, as permissões ERC-20 e Permit2 já existentes, a posse dos NFTs e os operadores. A mesma simulação determinística roda sobre esse estado, e a transação é executada com `eth_call` a partir da carteira para mostrar se a rede a recusaria. Nada é assinado nem enviado. Sem `carteira`, a demonstração usa a carteira de teste fictícia na Sepolia. `INFOSCAM_RPC_<REDE>` troca o RPC e `INFOSCAM_LIVE_CHAIN=0` desliga a consulta.
- **InfoScam Sentinel (`/sentinel`, `/incidente`):**
  - Rate limiting por IP e global por rota, trilha de auditoria encadeada por `SHA-256` com mascaramento automático de dados pessoais, isolamento de eventos de simulação em buffer dedicado e roteiro interativo de resposta a incidentes nos primeiros 30 minutos (`/incidente`).
- **InfoScam Security Lab (`/laboratorio`, `packages/security-lab`):**
  - Suíte isolada em memória que modela a API off-chain **Aurora Ledger Bridge** nas variantes **vulnerável** e **corrigida (`hardened`)**, cobrindo 6 classes de falha mapeadas a CWE e OWASP ASVS 5.0 (`LAB-01` a `LAB-06`: IDOR/BOLA, injeção em filtro de consulta, segredo hardcoded + hash fraco + ausência de MFA admin, aceitação de sessão expirada/revogada, ausência de rate limit em login e vazamento de credenciais/PII em logs mutáveis).
  - Complemento com aplicação real de terceiros (`lab/`, `pnpm lab`): **OWASP Juice Shop v19.2.1** (MIT), executado apenas em `127.0.0.1` com digest de imagem fixado. Quatro falhas exploradas na versão original e bloqueadas na corrigida (`lab/patches/`): acesso à cesta de outro usuário (IDOR), SQL injection no login, sessão sem expiração com aceitação de token sem assinatura (`alg: none`) e chave privada do JWT no código. O mesmo teste roda antes (porta 3001) e depois (porta 3002), sem quebrar o uso legítimo. Metodologia em [`docs/laboratorio.md`](docs/laboratorio.md) e último resultado em [`docs/laboratorio-resultados.md`](docs/laboratorio-resultados.md).

## Estrutura do repositório

```text
apps/
  web/                    Aplicação Next.js 16 (App Router), páginas e rotas de API
packages/
  core/                   Motor determinístico, criptografia Ed25519, analisadores, SafeSign, Sentinel e RBAC
  security-lab/           Ambiente isolado Antes/Depois (Aurora Ledger Bridge) e suíte de regressão OWASP ASVS 5.0
registry/                 Payload oficial assinado (registro.json) e assinatura Ed25519 destacada (registro.sig.json)
fixtures/                 Casos de teste de mensagens, transações e dados sintéticos do ambiente demo
scripts/                  Ferramentas de geração de par de chaves, assinatura, métricas, relatórios e teste de carga
docs/                     Relatórios técnicos gerados e roteiro operacional de resposta a incidentes
```

## Execução local e configuração

### Requisitos

- Node.js `>= 20.12`
- pnpm `10.14.0` (ativado via `corepack enable` ou `npx pnpm@10.14.0`)

### Comandos principais

```bash
pnpm install
pnpm gen-roteiro   # gera docs/roteiro-30-min.md a partir do código-fonte
pnpm gen-metricas  # recalcula apps/web/app/metricas/metricas.json sobre fixtures/casos
pnpm gen-lab       # executa a suíte de segurança e atualiza docs/relatorio-laboratorio.md
pnpm test          # executa as suítes Vitest (packages/core e packages/security-lab)
pnpm typecheck     # verificação estrita TypeScript em todo o monorepo
pnpm build         # build de produção Next.js
pnpm dev           # servidor local em http://localhost:3000
pnpm lab           # laboratório OWASP Juice Shop (requer Docker): antes em :3001, depois em :3002
```

### Controle de acesso e perfis operacionais

- Por padrão, a aplicação executa em **modo aberto de demonstração**, permitindo navegar por todas as telas e endpoints diretamente no navegador sem exigir configuração de contas externas.
- O seletor de perfil no cabeçalho (`GET /api/demo?papel=...`) grava um cookie `HttpOnly` local para alternância imediata entre `Investidor`, `Assessor` e `Analista SOC`, permitindo validar a matriz RBAC (`packages/core/src/acesso.ts`) e os bloqueios `acesso_nao_autorizado` no Sentinel (`INFOSCAM_ENFORCE_RBAC=1`).
- Em ambientes produtivos que exijam autenticação corporativa, o middleware oferece integração opcional com Clerk via variáveis de ambiente (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` e `INFOSCAM_REQUIRE_LOGIN=1`). Consulte [`.env.example`](.env.example).

### Assinatura do registro oficial

A chave privada Ed25519 nunca é versionada no repositório e é lida apenas via variável de ambiente `INFOSCAM_SIGNING_KEY` (hexadecimal de 32 bytes):

```bash
pnpm gen-keypair
# Atualize PINNED_KID e PINNED_PUBLIC_KEY_HEX em packages/core/src/registry/public-key.ts
# Exporte INFOSCAM_SIGNING_KEY no ambiente de execução e assine:
pnpm sign-registry
```

**Em caso de vazamento da chave privada** (roteiro também em `/incidente`):

1. Gere um novo par com `pnpm gen-keypair`, atualize `PINNED_KID` e `PINNED_PUBLIC_KEY_HEX` em `packages/core/src/registry/public-key.ts` e mova o `kid` antigo para `REVOKED_KIDS`.
2. Incremente `version` (e `PINNED_MIN_VERSION`), ajuste `issued_at`/`valid_until`, reassine com a nova chave e publique.
3. A partir daí, qualquer registro assinado com a chave vazada, inclusive um forjado, resulta em `revoked_key` → `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca `OFICIAL`.

## Documentação técnica complementar

- [Relatório Técnico do Laboratório de Segurança (`InfoScam Security Lab`)](docs/relatorio-laboratorio.md)
- [Laboratório com OWASP Juice Shop](docs/laboratorio.md) e [último resultado antes/depois](docs/laboratorio-resultados.md)
- [Roteiro Operacional de Resposta a Incidentes (30 minutos)](docs/roteiro-30-min.md)
- [Resultados e Metodologia do Teste de Carga (`InfoScam Sentinel`)](docs/carga.md)

## Licença

Este projeto é distribuído sob a licença **MIT** ([`LICENSE`](LICENSE)). Todas as dependências de produção utilizam exclusivamente licenças permissivas (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `ISC`, `0BSD`, `Unlicense`), sem inclusão de bibliotecas copyleft no runtime ou no bundle final (incluindo exclusão explícita do pacote opcional `sharp` em [`pnpm-workspace.yaml`](pnpm-workspace.yaml)).

## Declaração de uso de IA

- **Zero dependência de IA em tempo de execução:** Nenhuma verificação de autenticidade, pontuação de risco, simulação de transação ou mensagem explicativa do InfoScam utiliza chamadas a LLMs em runtime. Todos os vereditos são produzidos de forma determinística a partir de validação criptográfica Ed25519, regras explícitas e templates auditáveis.
- **Ferramentas de IA usadas no desenvolvimento:**
  - **Claude Code (Anthropic):** apoio na escrita de código, testes e documentação (motor de análise, registro assinado, decodificador de transações, Sentinel, interface e laboratório com OWASP Juice Shop).
  - **ChatGPT (OpenAI):** pesquisa inicial sobre o desafio e auditoria estática do projeto.
- **Supervisão humana:** todo o uso foi supervisionado pela equipe. As decisões de arquitetura, a modelagem de ameaças, os controles criptográficos e as validações finais foram revisadas, executadas e aprovadas pela equipe.
