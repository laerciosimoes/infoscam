# InfoScam

**Sistema Imunológico Bidirecional Web2 ↔ Web3 — Desafio D-10 ("Não caia no golpe nem deixe invadir").**

> **Em uma frase:** O InfoScam ajuda o investidor a conferir quem enviou uma mensagem e o que uma assinatura permitiria. Se um canal for comprometido, mostra como a equipe reage e como isso afeta a próxima consulta.

**Demonstração pública:** https://infoscam.vercel.app (abre direto em aba anônima no navegador, sem instalação nem cadastro — item 9.2-A).

O **InfoScam** protege investidores e infraestrutura em três frentes simultâneas: **autenticidade criptográfica de comunicação** (`Ed25519` v3 com TTL, anti-rollback e revogação instantânea), **Firewall Cognitivo pré-assinatura Web3** (decodificação ABI/EIP-712 + simulação Antes/Depois separando saldo imediato de permissão futura com a assistente **Lina**) e **defesa ativa de backend Web2 ↔ Web3** (simulação isolada de falhas + **Circuit Breaker** conectado ao roteiro de 30 minutos).

> **Ambiente de demonstração com dados sintéticos:** A instituição **Aurora Investimentos S.A.**, os domínios `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos para teste), as chaves Pix, os endereços de carteira/contrato (estilo Sepolia testnet), os códigos de sessão `IS-*` e o serviço **Aurora Ledger Bridge** existem exclusivamente para simulação local e demonstração funcional.

## Arquitetura em 4 Abas (Zero Atrito)

| Aba | Pergunta respondida | Fluxo implementado (`escolher → executar → entender → consultar a prova`) | Rota |
|---|---|---|---|
| **1. Verificar** | Isto é oficial? | Conferência explícita de links, carteiras, chaves Pix, CNPJs e códigos contra registro `Ed25519` v3, com comparação letra a letra de domínios parecidos e visão **Investidor** / **SOC e Engenharia**. | `/` e `/verificar` |
| **2. Assinatura Web3** | O que muda se eu assinar? | Decodificador (`approve`, `transfer`, `setApprovalForAll`, `permit`, `Permit2`, `mintQuota`) com preparação explícita + simulação **Antes / Depois** (`Saldo agora` vs. `Permissão de gasto`). | `/carteira` |
| **3. Laboratório** | Como a correção protege os dados? | Simulação didática **em memória** sobre dados sintéticos (separando `Resultado de referência` de `Resultado desta sessão`), com 6 casos ordenados por **CVSS** e ligação com contenção. | `/laboratorio` |
| **4. Resposta em 30 min** | O que acontece quando um canal é comprometido? | Simulador de contenção de canal (`IS-482913`), separação entre eventos confirmados pelo sistema e checklist manual (13 ações), e retorno direto ao Verificador após revogação. | `/incidente` |

## Capacidades técnicas por módulo

- **InfoScam Trust (`/oficial`, `/comunicados`, `GET /api/registro`):**
  - Registro oficial schema `v3` assinado em Ed25519 (`kid: is-demo-2026-12`), com chave pública e versão mínima fixadas no código (`PINNED_MIN_VERSION = 3`) para impedir ataques de rollback.
  - Lista de revogação explícita (`revoked[]`) que invalida imediatamente domínios, chaves Pix, carteiras, códigos ou comunicados descomissionados (`STATUS: REVOGADO`).
  - Distribuição via `/api/registro` com cabeçalho `Cache-Control: no-store, max-age=0, must-revalidate`, evitando propagação de estado revogado em cache, além de simulador de falhas criptográficas no navegador (`/oficial` e `/verificar`).
  - Chave de assinatura vazada: registros assinados por um `kid` listado em `REVOKED_KIDS` são recusados (`revoked_key`) antes mesmo da conferência da assinatura. O `kid` `is-demo-2026-10-vazada` é fictício e existe só para demonstração e testes. `/oficial` também memoriza no navegador a maior versão já conferida e recusa versões anteriores (cache desatualizado ou reenvio de registro anterior a uma revogação).
- **InfoScam Shield (`/verificar`, `/investigacao`, `/protocolo`, `/assessor`):**
  - Motor determinístico de verificação de links, domínios (detecção de homóglifos e imitação de marca), CNPJ, chaves Pix, BR Code EMV, carteiras e comunicados oficiais (`IS-C-*`), além de cruzamento entre CNPJ declarado e favorecido real do Pix (`/investigacao`) com emissão de laudo verificável por SHA-256 canônico.
  - Fluxo de abertura de incidente pelo investidor (`POST /api/denunciar`) a partir de `/verificar`, `/investigacao` e `/carteira`, com geração de protocolo `DEN-*`, mascaramento de PII (LGPD) e registro no Sentinel.
  - Geração e conferência de códigos temporários TOTP (`IS-XXXXXX`) em `/assessor` para mitigação de golpes de engenharia social e voz clonada.
  - **Consultas reais:** links e CNPJs fora do mundo da demo são consultados de verdade, com timeout de 3 s e cache de 6 h: data de registro do domínio por RDAP (`rdap.registro.br` para `.br`, `rdap.org` para os demais) e situação, data de abertura e CNAE na Receita pela BrasilAPI, com a OpenCNPJ como fonte de reserva. Se a fonte cair, o resultado diz "não foi possível consultar" e nunca vira "oficial". Os domínios `.example` e os CNPJs da Aurora continuam vindo de `fixtures/world/`, para a demo ser reproduzível. `INFOSCAM_LIVE_LOOKUPS=0` desliga as consultas externas.
  - **Marcas reais imitadas:** domínios que usam o nome de bancos, carteiras e serviços muito imitados em golpes no Brasil (Itaú, Bradesco, Nubank, Caixa, Banco do Brasil, Santander, gov.br, Correios e outros, em `packages/core/src/analyzers/known-brands.ts`) sem ser deles recebem o sinal "usa o nome … num domínio que não é da marca". A lista não torna nada oficial; só o registro assinado faz isso.
  - "Não reconhecido neste registro" não equivale a golpe comprovado: o verificador orienta a confirmar pelo canal oficial e exibe a versão e a validade do registro conferido. `/metricas` publica à parte os casos em que o motor ainda erra (`fixtures/casos/dificeis/`), com a consequência de cada erro para o usuário, e `/protocolo` aponta para os fascículos da Cartilha de Segurança do CERT.br.
- **InfoScam Guardian (`packages/core/src/lina`):**
  - Camada de explicabilidade determinística (**Lina**), que traduz vereditos técnicos e simulações de risco para português claro (Modo Iniciante e Modo Avançado) com base em templates fixos e verificáveis.
- **InfoScam SafeSign (`/carteira`, `POST /api/transacao/decodificar`):**
  - Decodificador de transações EVM e assinaturas tipadas EIP-712 (`approve`, `transfer`, `setApprovalForAll`, `mintQuota`, EIP-2612 `permit` e `Permit2`) com simulação Split-Screen Antes/Depois sobre saldos e permissões.
  - **Carteira real (estritamente somente leitura):** com o endereço público da carteira (`"carteira": "0x…"`) e a rede (`ethereum`, `base`, `polygon`, `arbitrum` ou `sepolia`), o servidor apenas lê de um RPC público, em um único bloco, o saldo nativo, o tipo dos contratos envolvidos (ERC-20, ERC-721 por ERC-165, ERC-1155, Permit2), símbolo e decimais, os saldos, as permissões ERC-20 e Permit2 já existentes, a posse dos NFTs e os operadores. A mesma simulação determinística roda sobre esse estado, e a chamada `eth_call` é simulada localmente no nó RPC apenas para verificar se a rede recusaria a operação. **Nenhuma transação é assinada ou transmitida na blockchain e nenhum contrato de terceiros é testado ou atacado (item 4.5).** Sem `carteira`, a demonstração usa a carteira de teste fictícia em memória. `INFOSCAM_RPC_<REDE>` troca o RPC e `INFOSCAM_LIVE_CHAIN=0` desliga a consulta.
- **InfoScam Sentinel & Circuit Breaker (`/sentinel`, `/incidente`, `POST /api/circuit-breaker`):**
  - Rate limiting por IP e global por rota, trilha de auditoria encadeada por `SHA-256` com mascaramento automático de dados pessoais, isolamento de eventos de simulação em buffer dedicado, **Disjuntor autônomo Web2 ↔ Web3** (rajada DDoS → HTTP 429 + revogação preventiva de `IS-482913` + modo de contingência no Verificador) e roteiro interativo dos primeiros 30 minutos (`/incidente`).
- **InfoScam Security Lab (`/laboratorio`, `packages/security-lab`):**
  - **Simulação didática em memória na demo pública (`/laboratorio`):** a rota pública não expõe um sistema vulnerável real na internet; ela executa apenas uma modelagem sintética determinística em memória (**Aurora Ledger Bridge**, sem banco de dados, sessões reais ou segredos) para demonstrar Antes vs. Depois em 6 classes de falha ordenadas por **CVSS** (`9.8` a `7.5`) e mapeadas a CWE e OWASP ASVS 5.0 (`LAB-01` a `LAB-06`: SQLi/NoSQLi, segredo hardcoded + hash fraco + ausência de MFA admin, IDOR/BOLA, aceitação de sessão expirada/revogada, vazamento de credenciais/PII em logs mutáveis e ausência de rate limit).
  - **Laboratório vulnerável isolado apenas local (`lab/`, `pnpm lab`, item 4.5):** como a organização não forneceu sistema-alvo para o D-10, utilizamos como aplicação de treino substituta o **OWASP Juice Shop v19.2.1** (licença MIT, digest fixado), executado **exclusivamente em `127.0.0.1`** e **nunca exposto na internet**. Quatro falhas foram exploradas na baseline local (porta `3001`) e bloqueadas na versão corrigida por `lab/patches/` (porta `3002`): acesso à cesta de outro usuário (IDOR), SQL injection no login, sessão sem expiração com aceitação de token sem assinatura (`alg: none`) e chave privada do JWT no código, preservando o uso legítimo. Metodologia em [`docs/laboratorio.md`](docs/laboratorio.md) e evidências em [`docs/laboratorio-resultados.md`](docs/laboratorio-resultados.md).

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

Este projeto é distribuído sob a licença **MIT** ([`LICENSE`](LICENSE)). Todas as dependências de produção da Solução utilizam exclusivamente licenças permissivas (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `0BSD`, `Unlicense`, `SIL OFL-1.1`), sem inclusão de bibliotecas copyleft no runtime ou no bundle final entregue (incluindo bloqueio explícito do pacote opcional `sharp` em [`pnpm-workspace.yaml`](pnpm-workspace.yaml) para evitar binários `libvips` sob LGPL).

### Ferramentas de desenvolvimento, compilação e testes locais (não distribuídas na Solução)

As ferramentas abaixo são utilizadas exclusivamente no ambiente local de desenvolvimento, build e testes (itens 9.5 e 13.5), sem que nenhum código delas seja copiado, embutido ou distribuído no runtime ou no bundle final da aplicação:

| Ferramenta / dependência de dev | Finalidade local | Licença |
|---|---|---|
| **Node.js** (`>= 20.12`) | Runtime de desenvolvimento, scripts e execução local | MIT |
| **pnpm** (`10.14.0`) | Gerenciador de pacotes e monorepo | MIT |
| **TypeScript** (`~5.9.3`) | Verificação estrita de tipos (`pnpm typecheck`) | Apache-2.0 |
| **Vitest** (`5.1.2`) + **Vite** (`8.4.0`) | Executor local de testes unitários e de segurança (`pnpm test`); inclui a subdependência transitiva de teste `lightningcss@1.33.0` (**MPL-2.0**), ausente do bundle e do servidor de produção | MIT (subdependência transitiva local `lightningcss`: **MPL-2.0**) |
| **tsx** (`4.23.15`) + **esbuild** (`0.28.2`) | Execução de scripts utilitários locais (`scripts/*.ts`) | MIT |
| **autocannon** (`9.0.0`) | Teste de carga local em `127.0.0.1` (`pnpm carga`) | MIT |
| **caniuse-lite** (`1.0.30001829`) | Base de compatibilidade usada apenas na compilação CSS do Next.js (ausente do runtime do servidor) | CC-BY-4.0 |
| **Docker** + **OWASP Juice Shop** (`v19.2.1`) | Laboratório vulnerável isolado exclusivamente em `127.0.0.1` (`pnpm lab`), nunca exposto nem empacotado na aplicação | Apache-2.0 (Docker) / MIT (OWASP Juice Shop) |

## Declaração de uso de IA

- **Zero dependência de IA em tempo de execução:** Nenhuma verificação de autenticidade, pontuação de risco, simulação de transação ou mensagem explicativa do InfoScam utiliza chamadas a LLMs em runtime. Todos os vereditos são produzidos de forma determinística a partir de validação criptográfica Ed25519, regras explícitas e templates auditáveis.
- **Ferramentas de IA usadas no desenvolvimento (itens 9.2 vii e 9.4):**
  - **Claude Code (Anthropic):** apoio na escrita de código, testes automatizados, motor de análise, registro assinado, decodificador de transações, Sentinel, interface e laboratório com OWASP Juice Shop.
  - **ChatGPT (OpenAI):** pesquisa inicial sobre o desafio, discussão técnica de ideias e auditoria estática/UX do projeto.
  - **Google Antigravity / Gemini (Google):** auditoria técnica e de UX no navegador, refatoração dos fluxos de interação (`Verificar`, `Assinatura Web3`, `Laboratório`, `Resposta em 30 min`), correções de roteamento 404, acessibilidade/responsividade, auditoria de licenças e atualização documental.
- **Conformidade e supervisão humana:** todos os trechos de código, textos e documentos incorporados ao projeto respeitam os termos de uso das respectivas ferramentas (item 9.4) e foram integralmente revisados, testados e validados pela equipe humana, que detém a autoria das decisões de arquitetura, modelagem de ameaças e controles criptográficos.
