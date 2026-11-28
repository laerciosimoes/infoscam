# PegaFraude

Verificador público para o investidor conferir, em segundos, se um link, CNPJ, chave Pix, carteira,
código de sessão, comunicado ou uma mensagem inteira é **oficial**, comparando com um registro oficial assinado
digitalmente (Ed25519). Demonstração do Hacklab GLINA, Desafio 10. A demo abre direto no navegador:
sem login, sem conta, sem instalar nada. Em `/verificar` a consulta é feita pelo servidor (`/api/verificar`);
a conferência da assinatura que não depende do servidor fica em `/oficial`, executada no seu navegador.

> **Todos os dados são fictícios.** A empresa "Aurora Investimentos S.A. (fictícia)", os domínios
> `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos, mas inventado), as chaves Pix,
> as carteiras/contratos (estilo Sepolia testnet), os códigos de sessão e todo o "mundo" consultado pelos
> analisadores (`fixtures/world`: idade de domínios, certificados, DMARC, dados de CNPJ de terceiros, CPF
> `123.456.789-09`) existem só para a demonstração.

## Como funciona

- **Oráculo fail-closed.** Um item só é `OFICIAL` se estiver no registro **e** a assinatura conferir com a
  chave pública fixada no código **e** o registro estiver dentro da validade. Assinatura inválida,
  registro vencido ou qualquer erro resultam em `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca em `OFICIAL`.
- **Chave pública fixada** em `packages/core/src/registry/public-key.ts`. O navegador não confia em chave
  servida junto com o registro.
- **Assinatura sobre JSON canônico** (chaves ordenadas, sem espaços) do payload `registry/registro.json`.
- **Uma caixa só.** O detector reconhece links, CNPJ, Pix (e-mail, telefone, chave aleatória), carteiras
  EVM, códigos de sessão `PF-123456` e números de comunicado `PF-C-2026-001`, tanto num valor solto quanto
  numa mensagem inteira colada.
- **Analisadores de risco.** Todo item que não é `OFICIAL` passa pelos analisadores de domínio, CNPJ e
  Pix (inclusive Pix copia-e-cola / BR Code); o texto da mensagem passa pelo analisador de conteúdo.
  Cada sinal tem peso e uma explicação curta em português. O motor de risco combina os sinais e a Lina
  resume o resultado em uma ou duas frases.
- Nenhuma pontuação numérica de risco é exposta nas respostas públicas: só a faixa (`risco`) e os `motivos`.

## Modelo de risco

Pontuação de 0 a 100 = soma dos grupos, cada grupo limitado ao seu teto (briefing, seção 05). Depois entram
as regras decisivas, que impõem uma faixa mínima para que um sinal gravíssimo não seja diluído.

| Grupo | Teto |
|-------|------|
| Identidade da empresa (CNPJ) | 20 |
| Domínio e infraestrutura | 25 |
| Conteúdo da mensagem | 25 |
| Pagamento (Pix) | 15 |
| Carteira e transação | 15 |

| Faixa | Pontos | Mensagem |
|-------|--------|----------|
| `baixo` | 0–29 | Nenhum sinal relevante. Mesmo assim, só é oficial o que consta no registro. |
| `atencao` | 30–69 | Alguns sinais estranhos. Confirme por um canal oficial antes de continuar. |
| `perigo` | 70–100 | Alta chance de golpe. Não pague, não assine e não informe dados. |

Regras decisivas:

- **Regra 1:** pedido de palavras de recuperação (seed phrase) ou senha de carteira = `perigo`, sempre.
- **Regra 2:** aprovação ilimitada ou ≥ saldo (`approve`, `increaseAllowance`, `permit` EIP-2612, Permit2) ou `setApprovalForAll(operador, true)` para endereço fora do registro = `perigo`, sempre (veja [Antes de assinar](#antes-de-assinar-carteira)).
- **Regra 3:** item no registro assinado com assinatura válida = `OFICIAL`; os analisadores nem rodam para ele.
- Domínio recém-criado que imita um domínio oficial (ou usa homoglifos) = `perigo`.
- Taxa para liberar dinheiro + chave Pix fora do registro = `perigo`.
- Mensagem que mistura itens oficiais com itens fora do registro = no mínimo `atencao`.
- Registro que não pôde ser confirmado = no mínimo `atencao` (fail-closed).

O risco da mensagem (`geral.risco`) é o pior entre a soma de todos os sinais e o risco de cada item.
Pesos, tetos, faixas e combinações ficam numa única tabela em `packages/core/src/risk/engine.ts`, para a
calibração semanal.

### Sinais

| Sinal | Grupo | Peso | Faixa mínima | Explicação |
|-------|-------|------|--------------|------------|
| `dominio_novo` | domínio | 15 | | registrado há menos de 30 dias |
| `dominio_certificado_novo` | domínio | 5 | | certificado TLS emitido há menos de 15 dias |
| `dominio_sem_dmarc` | domínio | 5 | | sem política DMARC |
| `dominio_imita_oficial` | domínio | 15 | | distância de edição ≤ 2, contém um domínio oficial, ou marca + palavra de serviço (`aurora-suporte`) |
| `dominio_ip` | domínio | 15 | atenção | link para endereço IP em vez de domínio |
| `dominio_homoglifo` | domínio | 20 | atenção | mesmo "esqueleto visual" de um domínio oficial (cirílico, `rn`→`m`, `0`→`o`) |
| `dominio_tld_incomum` | domínio | 5 | | `.xyz`, `.top`, `.click`, ... |
| `cnpj_invalido` | CNPJ | 20 | atenção | dígitos verificadores inválidos |
| `cnpj_baixado` | CNPJ | 20 | atenção | situação BAIXADA na Receita |
| `cnpj_situacao_irregular` | CNPJ | 15 | atenção | INAPTA, SUSPENSA ou NULA |
| `cnpj_recente` | CNPJ | 10 | | aberto há menos de 90 dias |
| `cnpj_cnae_nao_financeiro` | CNPJ | 5 | | CNAE fora da seção K (64–66) |
| `cnpj_nome_divergente` | CNPJ | 10 | | razão social e nome fantasia diferentes da marca |
| `pix_chave_pessoa_fisica` | Pix | 15 | atenção | chave CPF para pagamento "da empresa" |
| `pix_fora_do_registro` | Pix | 10 | | chave telefone, e-mail ou CNPJ que não é da empresa |
| `pix_email_imita_oficial` | Pix | 15 | atenção | e-mail da chave em domínio que imita o oficial |
| `brcode_crc_invalido` | Pix | 15 | atenção | CRC16 do Pix copia-e-cola não confere (código adulterado) |
| `brcode_favorecido_divergente` | Pix | 15 | atenção | nome do recebedor diferente da razão social oficial |
| `brcode_sem_chave` | Pix | 10 | atenção | BR Code Pix sem chave identificável |
| `texto_pede_seed` | conteúdo | 25 | perigo | pede seed phrase / palavras de recuperação (Regra 1) |
| `texto_pede_senha_carteira` | conteúdo | 25 | perigo | pede a senha da carteira (Regra 1) |
| `texto_taxa_liberacao` | conteúdo | 15 | atenção | cobra "taxa de liberação/desbloqueio/saque" |
| `texto_urgencia` | conteúdo | 10 | | "hoje", "urgente", "bloqueado", "prazo"... |
| `texto_ganho_garantido` | conteúdo | 10 | | "retorno garantido", "dobre seu dinheiro" |
| `carteira_aprovacao_ilimitada` | carteira | 15 | perigo | aprovação ilimitada ou ≥ saldo para endereço fora do registro (Regra 2) |
| `carteira_operador_nft` | carteira | 15 | perigo | `setApprovalForAll(true)` para operador fora do registro (Regra 2) |
| `carteira_aprovacao_ampla` | carteira | 10 | atenção | aprovação ilimitada ou operador de NFT, mesmo para endereço oficial |
| `carteira_destino_desconhecido` | carteira | 10 | atenção | destinatário, gastador ou contrato fora do registro |
| `carteira_funcao_desconhecida` | carteira | 10 | atenção | seletor desconhecido, dados ilegíveis ou tipo de assinatura desconhecido |
| `carteira_permit` | carteira | 5 | | assinatura fora da rede (permit/Permit2), sem taxa e sem aviso |
| `carteira_contrato_oficial` | carteira | 0 | | informativo: contrato, destino ou gastador consta no registro |

O analisador de texto ignora avisos que negam o pedido ("a Aurora nunca pede suas 12 palavras").
Quando um fato externo não pode ser consultado (tempo esgotado, erro ou entidade desconhecida), entra um
motivo informativo de peso zero ("não foi possível consultar a idade do domínio"); isso nunca torna um
item oficial.

### Fatos externos

Idade do domínio, certificado, DMARC e dados cadastrais do CNPJ vêm de um provedor assíncrono
(`WorldProvider`). No MVP ele é o mundo fictício em `fixtures/world/*.json` (idades relativas ao momento
da consulta, para a demo não envelhecer). Cada consulta tem timeout de 3 s e a requisição inteira tem
orçamento de 8 s. Provedores reais (RDAP, BrasilAPI) entram depois, atrás da mesma interface.

### Conjunto de casos e métricas

`fixtures/casos/legitimos/*.json` e `fixtures/casos/maliciosos/*.json` trazem a entrada e a faixa
esperada; `fixtures/casos/transacoes/{legitimas,maliciosas}/*.json` trazem o corpo de uma chamada a
`/api/transacao/decodificar` e a faixa esperada, e entram nas mesmas métricas (com uma linha separada). O teste `packages/core/test/casos.test.ts` calcula a taxa de detecção (malicioso com faixa
`atencao` ou `perigo`) e a de falsos positivos (legítimo com faixa diferente de `baixo`) e exige
detecção ≥ 90% e falsos positivos ≤ 2% (meta do briefing). As métricas aparecem em todo `pnpm test`;
para ver só elas:

```bash
pnpm --filter @pegafraude/core exec vitest run test/casos.test.ts
```

## Protocolo de verificação

`/protocolo` ("Isto é oficial?") ensina os 3 passos ao investidor: 1) não clique, digite o endereço do
PegaFraude; 2) cole no verificador; 3) na ligação, peça o código de sessão e confira. Traz também a lista
"a Aurora nunca pede" (senha, 12 palavras, taxa de liberação, Pix para pessoa física, instalar app por link).

### Códigos de sessão ao vivo (app do assessor)

- `/assessor` é uma **demonstração do app oficial do assessor**, sem login: escolha o assessor, veja o
  código `PF-` de 6 dígitos, a contagem regressiva e "leia este código ao cliente". O investidor copia o
  código para `/verificar` e vê `OFICIAL` com o nome do assessor ("código do assessor Marina Duarte (Aurora),
  válido até HH:MM", horário de Brasília).
- Estilo TOTP, sem estado: `HMAC-SHA256(segredo, "pf-sessao:v1:<id do assessor>:<janela>")`, truncamento
  dinâmico (RFC 4226), 6 dígitos, janelas de 300 s (`packages/core/src/session/totp.ts`). Vale a janela atual,
  a anterior (de 5 a 10 minutos para conferir) e a próxima (tolera relógio adiantado na virada da janela),
  comparando em tempo constante. Só assessores listados no registro assinado (`assessores`) geram ou aceitam
  código. No máximo 3 códigos são conferidos por consulta; os demais dão `NAO_FOI_POSSIVEL_CONFIRMAR`
  ("muitos códigos na mesma consulta"), para dificultar força bruta.
- Funciona contra voz clonada **quando o código vem do app oficial autenticado** do assessor.
- **Não é de uso único.** O PegaFraude não guarda estado (sem Redis/banco), então o mesmo código pode ser
  conferido mais de uma vez enquanto vale. Isso está dito na página `/assessor`.
- O segredo vem de `PEGAFRAUDE_SESSION_SECRET` (hex, ≥ 32 bytes; `openssl rand -hex 32`), nunca commitado.
  O Next.js lê variáveis de `apps/web/`: para `pnpm dev`, coloque-a em `apps/web/.env.local`; na Vercel, nas
  variáveis do projeto. **Sem o segredo** (ou com valor inválido), códigos ao vivo dão
  `NAO_FOI_POSSIVEL_CONFIRMAR` (fail-closed, com log no servidor), `/api/sessao` responde 503 e os códigos
  estáticos de `session_codes` continuam sendo conferidos. Se o registro não lista nenhum assessor, um código
  desconhecido é só `NAO_RECONHECIDO`.
- **Trocar `PEGAFRAUDE_SESSION_SECRET` invalida na hora os códigos já emitidos** (não há período de carência):
  quem estiver no meio de uma ligação precisa ler um código novo.

#### Limites

- Nesta demonstração o app do assessor é público para a banca testar. No produto, o código só aparece no app
  oficial autenticado do assessor (login + chave FIDO2) e nunca é exposto em endpoint público.
- Sem estado: o código não é de uso único e pode ser conferido mais de uma vez enquanto vale.

### Comunicados com selo

- Cada comunicado oficial consta no registro assinado (`comunicados`: `id`, `titulo`, `data`, `resumo`,
  `canal`) com número `PF-C-AAAA-NNN`. `/comunicados` lista os do registro verificado, cada um com o selo
  (número + "confira em pegafraude…/verificar?c=ID").
- Colar o número (ou abrir `/verificar?c=PF-C-2026-001`, que preenche e verifica sozinho) mostra `OFICIAL` e o
  texto oficial. Número que não consta = `NAO_RECONHECIDO`, "comunicado não consta no registro oficial".
- O texto do selo não traz domínio de propósito: o investidor digita o endereço do PegaFraude. Uma imagem de
  selo, sozinha, não prova nada.
- Uma mensagem com um selo verdadeiro e um link falso continua no mínimo `atencao` (regra da mensagem mista);
  um selo verdadeiro junto de um pedido de taxa, Pix ou senha também (o registro guarda o resumo do comunicado:
  o que a mensagem pedir além dele não é oficial).

### Roteiro de incidente (30 minutos)

`/incidente` e [`docs/roteiro-30-min.md`](docs/roteiro-30-min.md): papéis (comandante do incidente,
comunicação, técnico, jurídico), linha do tempo 0–5 / 5–15 / 15–30 min com checklist interativo (só no
navegador), modelos prontos (alerta no site e redes, pedido de derrubada ao registrador e à plataforma, aviso
ao banco do Pix suspeito, mensagem a investidores afetados, boletim de ocorrência), lista de evidências e "como
o PegaFraude ajuda em cada passo". Nada é enviado: nenhum SMS, e-mail ou mensagem real. O conteúdo fica em
`apps/web/app/incidente/roteiro.ts`; o markdown é gerado com `pnpm gen-roteiro` e um teste falha se os dois
divergirem.

## Antes de assinar (carteira)

A carteira mostra hexadecimal; `/carteira` mostra em português o que a transação faria. Nada é conectado,
assinado ou enviado: a página usa uma **carteira de teste fictícia** embutida e a simulação roda sobre
fixtures, sem RPC e sem rede.

- **O que é decodificado** (por seletor de 4 bytes, ABIs mínimas com `viem`): ERC-20 `transfer`,
  `transferFrom`, `approve`, `increaseAllowance`; ERC-721/1155 `setApprovalForAll`, `safeTransferFrom`,
  `safeBatchTransferFrom`, `transferFrom`, `approve` de um item; EIP-2612 `permit(...)` enviado na rede;
  Permit2 `approve`; envio de ETH (sem `data`). Assinaturas EIP-712 (typed data) por `primaryType`: `Permit`
  (EIP-2612 e o estilo DAI), `PermitSingle` e `PermitBatch` (Permit2 AllowanceTransfer) e
  `PermitTransferFrom`, `PermitBatchTransferFrom` e as variantes `...WitnessTransferFrom` (Permit2
  SignatureTransfer: um saque único do valor permitido para quem o gastador escolher; gastador fora do
  registro = `perigo`). A estrutura declarada em `types` precisa ser exatamente a do padrão (nomes, tipos e
  ordem); se não for, a assinatura é tratada como desconhecida ("estrutura diferente do padrão").
  Seletor desconhecido, dados truncados ou tipo de assinatura desconhecido = no mínimo `atencao`.
  **Ainda não decodificado:** ordens do Seaport (`OrderComponents`), comuns em golpes de NFT; hoje elas caem
  em "tipo de assinatura desconhecido" (`atencao`).
- **Prazos e rede.** Prazo (`deadline`, `sigDeadline`, `expiration`, `expiry`) já vencido aparece como "já
  expirou; não teria efeito" e a permissão não é mostrada como concedida. Assinatura sem `chainId` ("vale
  em qualquer rede") ou para outra rede = no mínimo `atencao`.
- **Quem é quem.** Contratos e carteiras oficiais vêm só do registro assinado (`wallets` e `contracts`).
  A lista de tokens fictícia (`fixtures/world/tokens.json`: AURX, USDC de teste, uma coleção de NFTs e o
  Permit2) só dá nome e casas decimais; ela nunca torna nada oficial. Registro com assinatura inválida ou
  vencido = nada é oficial (fail-closed) e a resposta nunca fica abaixo de `atencao`.
- **Simulação.** Os efeitos são aplicados a uma cópia do estado de `fixtures/world/wallet.json`
  (0,5 ETH, 300 AURX, 1.250 USDC, 3 NFTs, uma permissão antiga de 200 USDC e um operador antigo, para
  testar a revogação). A resposta traz antes/depois de cada saldo, permissão e operador tocados. Se o
  saldo não basta, a simulação avisa "saldo insuficiente; a transação falharia".
- **Valores.** `bigint` com as casas decimais do token, formato pt-BR. "Ilimitado" = ≥ 2^255 (inclui
  `MAX_UINT256`); no Permit2, `MAX_UINT160`. Endereços são comparados sem diferenciar maiúsculas; um
  endereço com maiúsculas/minúsculas misturadas cujo checksum EIP-55 não confere é recusado (400).
- **Risco.** Regra 2 acima; envio ou permissão limitada para endereço fora do registro = `atencao`;
  operação com contrato e destino oficiais dentro do saldo = `baixo` ("operação com contrato oficial");
  revogação (`approve(x, 0)`, `setApprovalForAll(x, false)`) = `baixo`.
- **Lina** diz o que sai, para quem e a permissão concedida em 1–2 frases, por exemplo: "Pare um
  instante: esta transação daria a 0x9f3a…30c1 acesso a TODO o seu saldo de USDC, para sempre. A Aurora
  Investimentos nunca pede isso; confirme pelo canal oficial antes de assinar."

Como testar: abra `/carteira` e clique num exemplo ("Aprovação ilimitada", "Operador de NFT",
"Assinatura permit", "Compra oficial"...), ou cole `para`/`data`/`valor` ou o JSON EIP-712 que uma
carteira pediria. Os exemplos são os mesmos casos de `fixtures/casos/transacoes/`, que entram nas
métricas do conjunto de casos.

```bash
curl -s localhost:3000/api/transacao/decodificar -H 'content-type: application/json' \
  -d '{"rede":"sepolia","para":"0x469a7d5391657e17116d9e54b680848b1334a0fc","data":"0x095ea7b30000000000000000000000009f3ad0ae3eb64b4500e1a436d7dfcb4cb07230c1ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"}'
```

### Páginas e API

| Rota | O que faz |
|------|-----------|
| `/` | Página inicial |
| `/verificar` | Caixa única, botões de exemplo, resumo da Lina, vereditos, faixa de risco e motivos por item |
| `/carteira` | Antes de assinar: carteira de teste, exemplos, decodificação, antes/depois, risco e Lina |
| `/oficial` | Baixa o registro e verifica a assinatura **no navegador** com a chave fixada |
| `/protocolo` | "Isto é oficial?": 3 passos, "a Aurora nunca pede", como funciona o selo |
| `/assessor` | Demonstração do app oficial do assessor: código de sessão ao vivo (5 min) |
| `/comunicados` | Comunicados do registro assinado, com selo; `/verificar?c=ID` confere |
| `/incidente` | Roteiro dos primeiros 30 minutos de um golpe, com checklist e modelos |
| `GET /api/sessao?assessor=id` | `{ codigo, validoAte, trocaEm, agora, assessor{id, nome, cargo} }`; 404 se o assessor não consta, 503 sem segredo ou com registro não confirmado |
| `GET /api/registro` | Payload + assinatura (`{ payload, signature }`) |
| `POST /api/transacao/decodificar` | `{ "rede": "sepolia", "para": "0x…", "data": "0x…", "valor"?: "wei" }` ou `{ "typedData": {...} }` (até 20.000 caracteres) → `{ tipo, kind, funcao, parametros, contrato, efeitos[{ativo, antes, depois, tipo}], falharia, risco, motivos, lina, registro, carteira }`, sem pontuação |
| `POST /api/verificar` | `{ "entrada": "..." }` (até 5.000 caracteres) → `{ itens[{tipo, valor, veredito, risco?, motivos}], geral{risco, lina, motivos}, registro, mensagem? }` |

```bash
curl -s localhost:3000/api/verificar -H 'content-type: application/json' \
  -d '{"entrada":"https://www.aurora-investimentos.example/resgate"}'
```

## Rodando

Requisitos: Node.js 20.12+ e pnpm 10.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # testes do núcleo (vitest, sem rede)
pnpm typecheck
pnpm build        # build de produção do Next.js
```

Estrutura:

```
apps/web/          Next.js (App Router): páginas e /api
packages/core/     funções puras: JSON canônico, verificação do registro, detector, oráculo,
                   analisadores (analyzers/), motor de risco (risk/), Lina (lina/), provedores (providers/),
                   decodificador e simulação de transações (wallet/)
registry/          registro.json (payload) + registro.sig.json (assinatura)
fixtures/world/    mundo fictício: domínios (idade, TLS, DMARC), CNPJs (dados da Receita), tokens e carteira de teste
fixtures/casos/    conjunto de casos legítimos e maliciosos (mensagens e transações)
scripts/           gen-keypair.ts, sign-registry.ts, gen-roteiro.ts
```

## Assinando o registro

A chave privada **nunca** é commitada. Ela entra só pela variável `PEGAFRAUDE_SIGNING_KEY` (hex, 32 bytes);
veja `.env.example`.

```bash
# 1. (somente ao trocar de chave) gerar um novo par
pnpm gen-keypair
#    → coloque PEGAFRAUDE_SIGNING_KEY no .env e o PUBLIC_KEY_HEX em
#      packages/core/src/registry/public-key.ts (troca de chave é intencional)

# 2. editar registry/registro.json e assinar
set -a; . ./.env; set +a
pnpm sign-registry
```

`sign-registry` sai com erro e não grava nada se a variável não estiver definida, se o payload for inválido
ou se a chave não corresponder à chave pública fixada. O registro atual (versão 2, com `assessores` e
`comunicados`; os dois campos são opcionais no esquema, então payloads antigos continuam válidos) vale de 28/11/2026 a 28/12/2026
(30 dias, cobrindo a cerimônia de 07/12). Depois disso o sistema responde `NAO_FOI_POSSIVEL_CONFIRMAR` até
ser reassinado com novas datas.

## Créditos

Lina © GLINA — kit oficial para participantes do Hacklab Glina 2026. As poses em `apps/web/public/lina/`
aparecem ao lado das frases da Lina (perigo → alerta, atenção → pensando, baixo → comemorando).

## Licenças

Código do projeto: MIT. Dependências de produção só com licenças permissivas (MIT, Apache-2.0, BSD,
ISC, 0BSD). `viem` (MIT) está fixado na versão exata 2.57.19 e é usado só para decodificar ABI e validar
typed data. Exceção a registrar: `caniuse-lite`, usado internamente pelo Next.js, é CC-BY-4.0
(atribuição, não copyleft). O pacote opcional `sharp` do Next.js (binários libvips sob LGPL) é ignorado
via `ignoredOptionalDependencies` em `pnpm-workspace.yaml`. Confira com:

```bash
pnpm licenses list --prod
```

## Declaração de uso de IA

> _Rascunho: completar antes da entrega._ Este projeto foi desenvolvido com apoio de ferramentas de IA
> (assistentes de código) para gerar e revisar partes do código, testes e documentação. As decisões
> de arquitetura, as regras de segurança e o conteúdo final foram revisados pela equipe. Detalhar aqui:
> ferramentas usadas, em quais partes e como o resultado foi validado.
