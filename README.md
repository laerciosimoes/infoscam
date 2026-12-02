# PegaFraude

**Transformar a confiança digital em algo verificável.**

O PegaFraude ajuda o investidor a conferir, em segundos, se um link, CNPJ, chave Pix, carteira, código de
sessão, comunicado, transação ou uma mensagem inteira é **oficial**, comparando com um registro oficial
assinado digitalmente (Ed25519). Também defende a si mesmo contra abuso. Demonstração do Hacklab GLINA,
Desafio 10. A demo abre direto no navegador, sem instalar nada. O site tem contas (cadastro aberto), e o acesso de
teste vem embutido: na página inicial, **"Entrar como analista demo (1 clique)"** entra sem senha, sem cadastro e
sem conta própria. Veja [Acesso](#acesso).

> **Todos os dados são fictícios.** A empresa "Aurora Investimentos S.A. (fictícia)", os domínios
> `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos, mas inventado), as chaves Pix,
> as carteiras/contratos (estilo Sepolia testnet), os códigos de sessão e todo o "mundo" consultado pelos
> analisadores (`fixtures/world`: idade de domínios, certificados, DMARC, dados de CNPJ de terceiros, CPF
> `123.456.789-09`) existem só para a demonstração.

## Três momentos, cinco módulos

| Momento | Pergunta | Módulos | Páginas |
|---------|----------|---------|---------|
| **Antes de confiar** | A mensagem, o link ou a carteira são reconhecidos pela instituição? Existem indícios de golpe? | PegaFraude Trust, PegaFraude Shield, PegaFraude Guardian | `/oficial`, `/comunicados`; `/verificar`, `/investigacao`, `/protocolo`, `/assessor`; quadros da Lina |
| **Antes de autorizar** | O que acontecerá com meu dinheiro e meus ativos se eu confirmar esta transação? | PegaFraude SafeSign, PegaFraude Guardian | `/carteira` |
| **Antes de registrar** | O sistema que escreve na blockchain tem controles capazes de impedir operações indevidas? | PegaFraude Sentinel | `/sentinel`, `/incidente` |

- **PegaFraude Trust**: infraestrutura de confiança digital (registro oficial assinado, com validade e versão).
- **PegaFraude Shield**: central de proteção ao investidor (verificador, investigação do analista, protocolo, código de sessão).
- **PegaFraude Guardian**: a Lina, que explica riscos em linguagem simples.
- **PegaFraude SafeSign**: proteção antes da assinatura (decodificador de transações).
- **PegaFraude Sentinel**: monitoramento e defesa da aplicação (limites, eventos, incidentes, carga).

## Antes de confiar

### PegaFraude Trust

_Infraestrutura de confiança digital._ Em `/verificar` a consulta é feita pelo servidor (`/api/verificar`);
a conferência da assinatura que não depende do servidor fica em `/oficial`, executada no seu navegador.

- **Oráculo fail-closed.** Um item só é `OFICIAL` se estiver no registro **e** a assinatura conferir com a
  chave pública fixada no código **e** o registro estiver dentro da validade. Assinatura inválida,
  registro vencido ou qualquer erro resultam em `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca em `OFICIAL`.
- **Chave pública fixada** em `packages/core/src/registry/public-key.ts`. O navegador não confia em chave
  servida junto com o registro.
- **Assinatura sobre JSON canônico** (chaves ordenadas, sem espaços) do payload `registry/registro.json`.
- **"Não reconhecido" não significa "golpe comprovado".** O selo diz `NÃO RECONHECIDO NESTE REGISTRO` e a tela
  completa: "confirme pelo canal oficial. Isso não prova que é golpe." O rodapé mostra a versão e a validade do
  registro conferido. Estar no registro prova correspondência com a lista oficial, não que um investimento seja
  seguro.

#### Revogação, chave vazada e cache

- **Item revogado** (`revogados`: `tipo`, `valor`, `revogado_em`, `motivo`; opcional desde a v3). Um domínio
  desativado, uma chave Pix vazada ou uma carteira comprometida saem das listas ativas e entram em `revogados`. O
  oráculo confere a revogação **antes** das listas ativas: um valor revogado nunca é `OFICIAL`, mesmo que tenha
  ficado esquecido em `domains` ou `pix_keys`. A resposta é `NAO_RECONHECIDO` com o selo `REVOGADO`, "revogado do
  registro oficial em <data>: <motivo>" e "não use; confirme pelo canal oficial", e o risco fica no mínimo
  `atencao` (golpistas reaproveitam justamente o que parece familiar). A comparação passa pelo mesmo detector da
  entrada, então formatos diferentes do mesmo CNPJ, link ou chave casam.
- **Chave de assinatura revogada.** `REVOKED_KIDS` em `packages/core/src/registry/public-key.ts` lista as chaves
  que nunca mais valem. Registro assinado por uma delas = `revoked_key` (antes mesmo de conferir a assinatura) e
  `NAO_FOI_POSSIVEL_CONFIRMAR`. O `kid` `pf-demo-2026-10-vazada` é fictício e existe só para a demonstração e os
  testes. Procedimento no caso de vazamento: veja [Assinando o registro](#assinando-o-registro).
- **Registro antigo (rollback).** `/oficial` lembra, no navegador, a maior versão que já conferiu. Uma versão menor
  depois disso (cache velho ou reenvio de um registro anterior à revogação, mesmo com assinatura válida) aparece
  como "mais antigo do que uma versão que este navegador já conferiu" e não é confiável. É uma conveniência por
  navegador (`localStorage`); sem armazenamento, só não há memória.
- **Quanto tempo um cache pode mentir.** O servidor embute o registro no build (`apps/web/lib/registry.ts`):
  revogar exige reassinar e publicar, e passa a valer no deploy seguinte. `/api/registro` é servida com
  `Cache-Control: public, max-age=60` e `/oficial` baixa com `no-store`. O limite absoluto é `valid_until`:
  qualquer cópia, por mais que um cache a guarde, deixa de ser aceita na validade e vira
  `NAO_FOI_POSSIVEL_CONFIRMAR`. Por isso a validade é curta (30 dias). Testes em
  `packages/core/test/revogacao.test.ts`.

Como assinar uma nova versão do registro: veja [Assinando o registro](#assinando-o-registro).

#### Comunicados com selo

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

### PegaFraude Shield

_Central de proteção ao investidor._

- **Uma caixa só.** O detector reconhece links, CNPJ, Pix (e-mail, telefone, chave aleatória), carteiras
  EVM, códigos de sessão `PF-123456` e números de comunicado `PF-C-2026-001`, tanto num valor solto quanto
  numa mensagem inteira colada.
- **Analisadores de risco.** Todo item que não é `OFICIAL` passa pelos analisadores de domínio, CNPJ e
  Pix (inclusive Pix copia-e-cola / BR Code); o texto da mensagem passa pelo analisador de conteúdo.
  Cada sinal tem peso e uma explicação curta em português. O motor de risco combina os sinais e a Lina
  resume o resultado em uma ou duas frases.
- Nenhuma pontuação numérica de risco é exposta nas respostas públicas: só a faixa (`risco`) e os `motivos`.
- **Visão do analista (`/investigacao`).** Quatro campos (URL do site, CNPJ anunciado, chave ou Pix copia-e-cola,
  telefone) e três cenários de 1 clique (`fixtures/casos/investigacoes/`). `POST /api/investigar` roda o mesmo
  motor sobre a URL, o CNPJ e o Pix e mostra as 5 etapas reais (registro oficial, domínio, Receita & CNPJ,
  Pix / BR Code, cruzamento de titularidade), cada achado com a sua fonte ("mundo fictício da demo" quando o
  fato vem das fixtures). O cruzamento compara o CNPJ declarado com o destinatário real do Pix (chave CPF →
  pessoa física; chave CNPJ → Receita fictícia; chave do registro → a empresa oficial; BR Code → favorecido):
  pessoa física ou outra empresa é **divergência de titularidade**. O laudo traz um medidor de 3 faixas
  (OFICIAL é um estado à parte), a tabela de evidências com severidade (Baixa/Média/Alta/Crítica, derivada da
  faixa que cada sinal força sozinho), a Lina e um cartão de auditoria com a impressão digital do laudo
  (SHA-256 do JSON canônico do resultado sem o próprio campo; "Copiar JSON" copia exatamente esse texto), a hora
  UTC, a versão e a chave do registro e o job `PF-INV-…`. A impressão digital mostra se o JSON foi alterado
  depois de emitido; não é uma assinatura. Só nesta visão, a divergência de titularidade põe um piso na faixa:
  Pix para pessoa física → pelo menos perigo; para outra empresa → pelo menos atenção (`/verificar` e os pesos
  do motor não mudam). Sem CNPJ digitado e com o site oficial, a empresa do registro vira o lado declarado. O
  telefone não é conferido nesta demo (não há base de denúncias), nunca muda o risco e não é aceito sozinho.
  Sem nota numérica, peso ou índice de confiança.

#### Modelo de risco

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
- **Regra 2:** aprovação ilimitada ou ≥ saldo (`approve`, `increaseAllowance`, `permit` EIP-2612, Permit2) ou `setApprovalForAll(operador, true)` para endereço fora do registro = `perigo`, sempre (veja [PegaFraude SafeSign](#pegafraude-safesign-antes-de-assinar)).
- **Regra 3:** item no registro assinado com assinatura válida = `OFICIAL`; os analisadores nem rodam para ele.
- Domínio recém-criado que imita um domínio oficial (ou usa homoglifos) = `perigo`.
- Taxa para liberar dinheiro + chave Pix fora do registro = `perigo`.
- Mensagem que mistura itens oficiais com itens fora do registro = no mínimo `atencao`.
- Registro que não pôde ser confirmado = no mínimo `atencao` (fail-closed).

O risco da mensagem (`geral.risco`) é o pior entre a soma de todos os sinais e o risco de cada item.
Pesos, tetos, faixas e combinações ficam numa única tabela em `packages/core/src/risk/engine.ts`, para a
calibração semanal.

##### Sinais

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

##### Fatos externos

Idade do domínio, certificado, DMARC e dados cadastrais do CNPJ vêm de um provedor assíncrono
(`WorldProvider`). No MVP ele é o mundo fictício em `fixtures/world/*.json` (idades relativas ao momento
da consulta, para a demo não envelhecer). Cada consulta tem timeout de 3 s e a requisição inteira tem
orçamento de 8 s. Provedores reais (RDAP, BrasilAPI) entram depois, atrás da mesma interface.

##### Conjunto de casos e métricas

`fixtures/casos/legitimos/*.json` e `fixtures/casos/maliciosos/*.json` trazem a entrada e a faixa
esperada; `fixtures/casos/dificeis/` guarda casos que o motor **erra hoje** (4 golpes não detectados, 2 falsos
positivos), cada um com a consequência do erro para o usuário. Eles aparecem à parte em `/metricas`, junto com o
número combinado, e ficam fora da meta (um teste obriga a mover para o conjunto principal o caso que passar a
acertar); `fixtures/casos/transacoes/{legitimas,maliciosas}/*.json` trazem o corpo de uma chamada a
`/api/transacao/decodificar` e a faixa esperada, e entram nas mesmas métricas (com uma linha separada). O teste `packages/core/test/casos.test.ts` calcula a taxa de detecção (malicioso com faixa
`atencao` ou `perigo`) e a de falsos positivos (legítimo com faixa diferente de `baixo`) e exige
detecção ≥ 90% e falsos positivos ≤ 2% (meta do briefing). Os carregadores e o cálculo ficam em
`packages/core/src/casos.ts` (`@pegafraude/core/casos`, só Node). `pnpm gen-metricas` roda o mesmo motor e grava
`apps/web/app/metricas/metricas.json`, publicado em `/metricas` (detecção, falsos positivos, faixa exata, mensagens
x transações e a tabela caso a caso, sem a pontuação interna); `test/metricas.test.ts` falha se o JSON commitado
divergir de uma execução nova. As métricas aparecem em todo `pnpm test`; para ver só elas:

```bash
pnpm --filter @pegafraude/core exec vitest run test/casos.test.ts
```

#### Protocolo de verificação

`/protocolo` ("Isto é oficial?") ensina os 3 passos ao investidor: 1) não clique, digite o endereço do
PegaFraude; 2) cole no verificador; 3) na ligação, peça o código de sessão e confira. Traz também a lista
"a Aurora nunca pede" (senha, 12 palavras, taxa de liberação, Pix para pessoa física, instalar app por link).

#### Códigos de sessão ao vivo (app do assessor)

- `/assessor` é uma **demonstração do app oficial do assessor** (sem o login do assessor): escolha o assessor, veja o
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
- **Não é de uso único.** Os códigos não guardam estado (nem no Redis do Sentinel), então o mesmo código pode ser
  conferido mais de uma vez enquanto vale. Isso está dito na página `/assessor`.
- O segredo vem de `PEGAFRAUDE_SESSION_SECRET` (hex, ≥ 32 bytes; `openssl rand -hex 32`), nunca commitado.
  O Next.js lê variáveis de `apps/web/`: para `pnpm dev`, coloque-a em `apps/web/.env.local`; na Vercel, nas
  variáveis do projeto. **Sem o segredo** (ou com valor inválido), códigos ao vivo dão
  `NAO_FOI_POSSIVEL_CONFIRMAR` (fail-closed, com log no servidor), `/api/sessao` responde 503 e os códigos
  estáticos de `session_codes` continuam sendo conferidos. Se o registro não lista nenhum assessor, um código
  desconhecido é só `NAO_RECONHECIDO`.
- **Trocar `PEGAFRAUDE_SESSION_SECRET` invalida na hora os códigos já emitidos** (não há período de carência):
  quem estiver no meio de uma ligação precisa ler um código novo.

##### Limites

- Nesta demonstração o app do assessor é público para a banca testar. No produto, o código só aparece no app
  oficial autenticado do assessor (login + chave FIDO2) e nunca é exposto em endpoint público.
- Sem estado: o código não é de uso único e pode ser conferido mais de uma vez enquanto vale.

### PegaFraude Guardian

_Assistente de segurança._ É a Lina: cada resultado de `/verificar` e `/carteira` vem com um quadro "Lina ·
PegaFraude Guardian" que explica o risco em uma ou duas frases e diz o que fazer agora. As frases saem de
modelos determinísticos (`packages/core/src/lina/templates.ts`), testados um a um: nada de LLM decidindo o
que é oficial. Quem decide é o registro assinado (Trust) e o motor de risco (Shield); a Lina só traduz.

## Antes de autorizar

### PegaFraude SafeSign: antes de assinar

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

## Antes de registrar

### PegaFraude Sentinel

_Monitoramento e defesa da aplicação._ O PegaFraude também precisa resistir a ataques: sobrecarga, força bruta
e sondagem. Tudo fica visível em `/sentinel`, uma página pública e só de leitura, com dados mascarados.

- **Limite de requisições em toda API pública** (por IP, por minuto): `/api/verificar` 20, `/api/investigar` 20,
  `/api/transacao/decodificar` 20, `/api/sessao` 10, `/api/sentinel/simular` 5, `/api/sentinel/eventos` 60; e
  600/min por rota no total. Acima do limite: `429`, `Retry-After` e mensagem em português. Um cliente barrado
  pelo limite por IP não consome o limite global da rota, e uma recusa global devolve a vaga do IP (nos
  contadores em memória). O limite global protege o serviço inteiro, ao custo de, num ataque distribuído,
  responder 429 a todos naquela rota até o minuto virar; cada recusa global gera `limite_excedido` (média).
- **De onde vem o IP.** Na Vercel (`VERCEL=1`): `x-vercel-forwarded-for`, depois `x-real-ip`, cabeçalhos que a
  própria plataforma define. `x-forwarded-for` (primeiro item) só é aceito com `PEGAFRAUDE_TRUST_PROXY=1`, para
  quando um proxy reverso nosso o define. Fora disso o cabeçalho é do cliente e não vale: todos caem no balde
  "desconhecido".
- **Store plugável.** Com `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL` +
  `KV_REST_API_TOKEN`, da integração da Vercel), os contadores ficam no Upstash Redis (janela deslizante,
  timeout de 1 s). Sem eles, ficam na memória de cada instância (janela fixa); na Vercel sem Upstash, o servidor
  avisa uma vez no log que **os limites valem por instância** (um atacante que cair em várias instâncias passa
  de 20/min no total).
- **Disponibilidade x vereditos.** Se o Upstash falhar, os contadores em memória da instância decidem no lugar
  dele (os limites continuam valendo, por instância) e o evento `limiter_indisponivel` é registrado; 3 falhas
  em 5 min abrem um incidente médio, com alerta. Só se até os contadores locais falharem a requisição passa
  (falha aberta). Os vereditos nunca dependem do store: continuam fail-closed como antes.
- **Log de eventos encadeado por hash.** Cada evento é `{ts, tipo, rota, ipHash, detalhe, prevHash, hash}`, com
  `hash = SHA-256(prevHash + JSON canônico do evento)`. Editar, apagar (inclusive o mais novo ou o mais antigo)
  ou reordenar uma linha quebra a cadeia (`cadeiaValida: false`): além dos elos, o servidor confere o último
  hash e a contagem que guarda à parte e, enquanto o buffer não deu a volta, que o primeiro evento parte do
  hash zero. Isso mostra adulteração do log exibido (o compartilhado, com Upstash, ou a memória da instância); a
  cadeia não é ancorada fora do servidor.
  `ipHash` é um HMAC-SHA256 do IP com `PEGAFRAUDE_SENTINEL_SALT` (≥ 16 caracteres; mais curto é ignorado com
  aviso) ou, sem ele, o segredo de sessão; sem nenhum dos dois, uma chave derivada do token do Upstash (com erro
  no log) ou, por fim, uma chave aleatória por instância. O IP nunca é guardado, e a API pública mostra só os 8
  primeiros caracteres do hash. O texto digitado nunca entra num evento, e CPF, CNPJ e e-mail
  são mascarados em todo detalhe. Buffer circular dos últimos 500 eventos; o mesmo evento (tipo + rota +
  origem) entra no máximo uma vez por minuto, para o log continuar legível sob ataque.
- **Log compartilhado entre instâncias (Upstash).** A detecção (janelas deslizantes) continua em cada
  instância; só os eventos e incidentes resultantes, já mascarados, são copiados para o Redis, depois da resposta
  (`after()`, timeout de 1 s; uma falha só vai para o log e nunca muda a resposta nem o veredito). O log
  compartilhado tem a própria cadeia de hash, com o mesmo `chainEvent`/`verifyChainState` e o mesmo buffer de 500:
  cada lote é encadeado sobre o último hash conhecido e gravado por um script Lua que só anexa se o topo ainda for
  aquele (compare-and-append); se outra instância anexou antes, o lote é reencadeado sobre o topo novo (até 3
  tentativas, depois é descartado com log). Incidentes são mesclados pela chave regra + `ipHash` (ou `*` nas regras
  globais) + simulado, com janela aberta de 15 min: o id da primeira instância vale, as outras somam `contagem` e
  movem `ultimoVisto`; no máximo 50. O webhook só sai quando a gravação compartilhada diz que o incidente é novo (ou,
  se ela falhar, pela decisão local). `/api/sentinel/simular` espera a própria gravação, para o próximo `GET`
  mostrar o incidente em qualquer instância. O painel e a API leem o log compartilhado
  (`armazenamentoEventos: 'upstash'`); se a leitura falhar, mostram a memória da instância e dizem isso em
  `instancia`. Sem Upstash, tudo fica como antes, em memória (`armazenamentoEventos: 'memoria'`). A lógica pura
  (reencadear, mesclar, aparar) fica em `packages/core/src/sentinel/shared.ts`, testada com um store falso; o
  adaptador está em `apps/web/lib/sentinel/shared-log.ts`.
- **Eventos** (limiares numa tabela só, `packages/core/src/sentinel/events.ts`):

  | Evento | Gravidade | Quando |
  |--------|-----------|--------|
  | `limite_excedido` | média | requisição acima do limite por IP ou do limite global da rota |
  | `rajada_nao_reconhecido` | média | ≥ 10 respostas com `NAO_RECONHECIDO` do mesmo IP em 1 min |
  | `forca_bruta_codigo` | alta | ≥ 5 códigos de sessão errados do mesmo IP em 5 min ("muitos códigos na mesma consulta" conta 1 vez por consulta) |
  | `registro_nao_confiavel` | alta | assinatura ou validade do registro falhou numa consulta |
  | `sondagem_limiar` | média | ≥ 15 entradas distintas e quase idênticas (distância de edição ≤ 3) do mesmo IP em 2 min; a mesma entrada repetida em até 10 s (clique duplo) é ignorada |
  | `limiter_indisponivel` | baixa (3 em 5 min: incidente médio) | o Upstash falhou e os contadores locais decidiram |

  Para a sondagem, uma amostra normalizada da entrada (até 256 caracteres) fica só na memória, por no
  máximo 2 minutos, e nunca vai para o log nem para a API.
- **Incidentes.** Todo evento de gravidade alta abre um incidente; 3 eventos médios da mesma origem em 5 min
  também. O incidente tem id, gravidade, primeira e última ocorrência, contagem e link para o roteiro
  `/incidente`. O id leva um sufixo aleatório (`INC-AAAAMMDD-xxxxxx`), para não colidir entre instâncias. A
  contagem é de eventos registrados: repetições em menos de 1 minuto viram uma linha só e não somam, mas mantêm
  o incidente aberto. Enquanto aberto (até 15 min depois da última ocorrência), o mesmo padrão soma no mesmo
  incidente e não gera novo alerta.
- **Alerta.** Com `PEGAFRAUDE_ALERT_WEBHOOK` (URL https de webhook do Discord ou Slack), cada incidente novo
  gera um POST JSON `{content, text}` com timeout de 2 s, enviado depois da resposta (`after()` do Next.js):
  nunca atrasa nem derruba a consulta do usuário. Sem webhook, o incidente aparece só em `/sentinel` e no log
  do servidor. Incidentes simulados nunca disparam o webhook.
- **Simulação de ataque.** Em `/sentinel`, "Simular força bruta", "Simular rajada" e "Simular sondagem"
  injetam eventos sintéticos (`simulado: true`, origem `simulado`) direto no detector. Nenhum tráfego real é
  gerado, os contadores de limite de verdade não são tocados e nenhum alerta é enviado ao time (só o painel).
  A força bruta abre um incidente de gravidade alta na hora. Os cenários ficam em
  `packages/core/src/sentinel/simulate.ts`, com testes.
- **Cabeçalhos de segurança.** CSP só com a própria origem (`'unsafe-inline'` para scripts e estilos, porque o
  Next.js injeta o payload RSC e estilos inline), `frame-ancestors 'none'`, HSTS (2 anos),
  `Permissions-Policy` com câmera, microfone e geolocalização desligados, mais `nosniff`, `no-referrer`,
  `X-Frame-Options: DENY` e `Cross-Origin-Opener-Policy`.
- **Teste de carga.** `pnpm carga <alvo>` (`scripts/carga.ts`, autocannon) só aceita `localhost`/`127.0.0.1`,
  `https://pegafraude.vercel.app`, previews `https://pegafraude-*-laerciosimoes-projects.vercel.app` e hosts
  listados exatamente em `PEGAFRAUDE_CARGA_HOSTS` (separados por vírgula); qualquer outro alvo é recusado com
  explicação e código de saída 1. Um cliente agressivo martela `/api/verificar` e `/` enquanto um visitante
  normal consulta a cada 4 s; o relatório (p50/p95, 2xx, 429, 5xx), com a leitura tirada dos números, vai para
  [`docs/carga.md`](docs/carga.md). O script sai com 1 se houver qualquer 5xx ou erro de rede. Localmente, suba o
  servidor com `PEGAFRAUDE_TRUST_PROXY=1` para os dois fluxos contarem como clientes distintos.

#### Limites do Sentinel

- A detecção é por instância: um ataque espalhado por várias instâncias soma em cada uma separadamente (os
  incidentes resultantes se juntam no log compartilhado, mas um limiar como "5 códigos em 5 min" vale por
  instância). Sem Upstash, eventos e incidentes ficam só na memória de cada instância e o painel pode mudar
  conforme a instância que responde.
- A gravação no log compartilhado é assíncrona (depois da resposta): um evento pode levar até ~1 s para aparecer
  no painel, e sob concorrência extrema um lote pode ser descartado (com log) depois de 3 tentativas.
- O agrupamento de eventos idênticos (no máximo um por minuto) é por instância: o log compartilhado pode ter uma
  cópia do mesmo evento por instância.
- Os incidentes compartilhados são listados pela ordem de criação (o mais recente criado primeiro), não pela
  última ocorrência.
- Uma gravação que estoura o timeout de 1 s ainda pode chegar depois; nesse caso a decisão de alerta já usou a
  regra local, então um webhook duplicado é possível (raro).
- Fora da Vercel e sem `PEGAFRAUDE_TRUST_PROXY=1`, todos os clientes dividem o balde "desconhecido". Não ligue
  `PEGAFRAUDE_TRUST_PROXY=1` num `next start` exposto direto à internet: o cliente poderia forjar o cabeçalho.
- `/api/registro` é estática (servida do cache da Vercel) e não passa pelo limitador.

### Roteiro de incidente (30 minutos)

`/incidente` e [`docs/roteiro-30-min.md`](docs/roteiro-30-min.md): papéis (comandante do incidente,
comunicação, técnico, jurídico), linha do tempo 0–5 / 5–15 / 15–30 min com checklist interativo (só no
navegador), modelos prontos (alerta no site e redes, pedido de derrubada ao registrador e à plataforma, aviso
ao banco do Pix suspeito, mensagem a investidores afetados, boletim de ocorrência), lista de evidências e "como
o PegaFraude ajuda em cada passo". Nada é enviado: nenhum SMS, e-mail ou mensagem real. O conteúdo fica em
`apps/web/app/incidente/roteiro.ts`; o markdown é gerado com `pnpm gen-roteiro` e um teste falha se os dois
divergirem.

## Laboratório (fase 3)

Sem pacote de laboratório publicado pela organização, usamos uma aplicação de treino substituta, como prevê o
material de apoio do desafio: **OWASP Juice Shop v19.2.1** (MIT), só em `127.0.0.1`, com o digest da imagem fixado.
Quatro falhas da matriz de ameaças: acesso ao perfil de outra pessoa (IDOR), entrada não validada (SQL injection),
sessão (token sem prazo e token sem assinatura aceito) e segredo exposto no código (chave privada do JWT). Cada uma
tem reprodução, impacto, causa, correção (`lab/patches/`) e teste de regressão. A matriz liga cada falha a um
controle da OWASP ASVS 5.0.0 (sem alegar certificação).

```bash
pnpm lab   # precisa de Docker: sobe antes (3001) e depois (3002), testa os dois e grava o relatório
```

Documentação: [`docs/laboratorio.md`](docs/laboratorio.md). Último resultado, com a versão examinada:
[`docs/laboratorio-resultados.md`](docs/laboratorio-resultados.md).

## Acesso

O PegaFraude pede uma sessão em tudo, menos na página inicial, e já traz o acesso de teste embutido. As contas ficam no **Clerk** (serviço externo de
autenticação, provisionado pelo Vercel Marketplace), com telas em português no tema escuro do site.

- **Cadastro aberto:** qualquer pessoa cria a própria conta em [`/criar-conta`](https://pegafraude.vercel.app/criar-conta)
  e entra em [`/entrar`](https://pegafraude.vercel.app/entrar).
- **Acesso demo em 1 clique (para a avaliação):** o botão **"Entrar como analista demo (1 clique)"**, na página
  inicial e em `/entrar`, chama `GET /api/demo` (pública, sem sessão, mas com limite de 30/min por IP no Sentinel). A rota acha o
  usuário demo compartilhado pelo ID externo fixo (ou o cria na primeira vez, **sem senha**, pela API de backend
  do Clerk), emite um *sign-in token* do Clerk válido por 5 minutos e responde `303` para
  `/entrar?__clerk_ticket=…`; o componente de login do Clerk consome o ticket e leva a `/investigacao` (ou ao
  `redirect_url` informado, só se for um caminho do próprio site; qualquer outro destino é descartado). Não existe
  senha demo em lugar nenhum. Se o Clerk falhar, a rota responde `503` com `{ "erro": "…" }`, sem detalhes.
  A conta é compartilhada: os dados da demo são fictícios e nada do que se digita é guardado.
- **Rotas públicas** (lista única e testada em `packages/core/src/acesso.ts`): `/`, `/entrar` e `/criar-conta`
  (com as subpáginas do Clerk), `GET /api/registro` (o registro assinado é público: o navegador confere a
  assinatura sozinho), `GET /api/demo` (o acesso demo) e os arquivos estáticos. A comparação é literal e sensível a maiúsculas: `/entrar-falso`,
  `/API/registro`, `//entrar` ou `/%65ntrar` não são públicas.
- **Sem sessão:** páginas redirecionam para `/entrar` e voltam ao endereço original depois do login; `/api/*`
  responde `401` com `{ "erro": "…" }`, antes de a rota rodar (sem leitura do corpo e sem evento do Sentinel).
  Quem faz isso é `apps/web/proxy.ts` (`clerkMiddleware`).
- **Instância de desenvolvimento do Clerk:** instâncias de produção do Clerk exigem um domínio próprio, e
  `pegafraude.vercel.app` não é. Por isso a demo usa a instância de desenvolvimento do Marketplace: o Clerk mostra
  um selo "development mode" e limita o número de usuários. Com uma chave de produção (`pk_live_`), as chamadas ao
  Clerk passam pelo próprio site em `/__clerk` (`frontendApiProxy`); a CSP só abre o necessário (Frontend API do
  Clerk, `img.clerk.com`, Cloudflare Turnstile e `worker-src 'self' blob:`). A telemetria do Clerk fica desligada.

## Páginas e API

| Rota | O que faz |
|------|-----------|
| `/` | Página inicial: os 3 momentos e os 5 módulos (pública) |
| `/entrar`, `/criar-conta` | Login e cadastro (Clerk, em português; públicas) |
| `/verificar` | Caixa única, botões de exemplo, resumo da Lina, vereditos, faixa de risco e motivos por item |
| `/investigacao` | PegaFraude Shield, visão do analista: cenários de 1 clique, 4 campos, etapas do motor, medidor de veredito, CNPJ declarado x destinatário real do Pix, evidências, Lina e trilha de auditoria (SHA-256); "Exportar laudo (PDF)" imprime em preto no branco |
| `/carteira` | Antes de assinar: carteira de teste, exemplos, decodificação, antes/depois, risco e Lina |
| `/oficial` | Baixa o registro e verifica a assinatura **no navegador** com a chave fixada; lista os revogados e avisa se a versão for mais antiga do que uma já conferida |
| `/protocolo` | "Isto é oficial?": 3 passos, "a Aurora nunca pede", como funciona o selo |
| `/assessor` | Demonstração do app oficial do assessor: código de sessão ao vivo (5 min) |
| `/comunicados` | Comunicados do registro assinado, com selo; `/verificar?c=ID` confere |
| `/incidente` | Roteiro dos primeiros 30 minutos de um golpe, com checklist e modelos |
| `/checklist` | Checklist do D-10: cada fase, RF1–RF8, requisito não funcional e item de entrega, com estado (feito, parcial, pendente), link e o que falta |
| `/metricas` | Métricas do conjunto de casos, geradas pelo motor (`pnpm gen-metricas`): detecção, falsos positivos, faixa exata e tabela caso a caso |
| `/sentinel` | PegaFraude Sentinel: limites ativos, eventos recentes, incidentes, estado da cadeia de hash e simulação de ataque |
| `GET /api/sentinel/eventos` | `{ limites, cadeiaValida, cadeia{ultimoHash, total}, incidentes[], eventos[] (últimos 100, mais novo primeiro), armazenamentoEventos ('upstash' \| 'memoria'), instancia, armazenamentoLimites, alertaConfigurado }`, só dados mascarados (`ipHash` com 8 caracteres) |
| `POST /api/sentinel/simular` | `{ "cenario": "forca_bruta" \| "rajada" \| "sondagem" }` → eventos sintéticos (`simulado: true`) e incidentes gerados; limite próprio de 5/min |
| `GET /api/sessao?assessor=id` | `{ codigo, validoAte, trocaEm, agora, assessor{id, nome, cargo} }`; 404 se o assessor não consta, 503 sem segredo ou com registro não confirmado |
| `GET /api/registro` | Payload + assinatura (`{ payload, signature }`); pública |
| `GET /api/demo` | Acesso demo em 1 clique (pública): `303` para `/entrar?__clerk_ticket=…` (ticket do Clerk de 5 min); `?redirect_url=` só aceita caminho do próprio site (padrão `/investigacao`); `503 { erro }` se o Clerk falhar; limite de 30/min por IP |
| `POST /api/transacao/decodificar` | `{ "rede": "sepolia", "para": "0x…", "data": "0x…", "valor"?: "wei" }` ou `{ "typedData": {...} }` (até 20.000 caracteres) → `{ tipo, kind, funcao, parametros, contrato, efeitos[{ativo, antes, depois, tipo}], falharia, risco, motivos, lina, registro, carteira }`, sem pontuação |
| `POST /api/investigar` | `{ "url"?, "cnpj"?, "pix"?, "telefone"? }` (URL, CNPJ ou Pix obrigatório; telefone sozinho → 400; até 2.000 caracteres cada, corpo até 32 KiB, acima → 413) → `{ veredito{estado, risco, rotulo}, lina, etapas[{id, titulo, descricao, status, achados[{texto, fonte, severidade?}]}], titularidade{estado, titulo, motivo}, declarado, destinatario, evidencias[{categoria, fonte, severidade, justificativa}], telefone{informado, nota}, registro, mensagem?, auditoria{sha256, algoritmo, emitidoEm, jobId, registro{versao, kid, assinaturaValida, dentroDaValidade}} }`, sem pontuação; em erro interno, `500` com `{ erro, registro{versao: null, assinatura_valida: false, dentro_da_validade: false} }` (nunca OFICIAL) |
| `POST /api/verificar` | `{ "entrada": "..." }` (até 5.000 caracteres) → `{ itens[{tipo, valor, veredito, risco?, motivos}], geral{risco, lina, motivos}, registro, mensagem? }` |

```bash
curl -s localhost:3000/api/verificar -H 'content-type: application/json' \
  -d '{"entrada":"https://www.aurora-investimentos.example/resgate"}'
```

Toda rota de `/api/*` acima exige sessão (sem ela, `401`), menos `/api/registro` (pública, estática e servida do cache, fora do limitador) e `/api/demo` (pública). Todas, menos `/api/registro`, passam pelo limitador do Sentinel: acima do limite, `429` com `Retry-After` e `{ erro, tenteEmSegundos }`. O `curl` acima precisa do cookie de uma sessão (`-H 'cookie: __session=…'`).

## Rodando

Requisitos: Node.js 20.12+ e pnpm 10.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # testes do núcleo (vitest, sem rede)
pnpm typecheck
pnpm build        # build de produção do Next.js
pnpm gen-metricas # regrava apps/web/app/metricas/metricas.json (depois de mudar o motor ou os casos)
pnpm carga http://localhost:3000   # teste de carga (servidor: PEGAFRAUDE_TRUST_PROXY=1 pnpm --filter @pegafraude/web start; CARGA_COOKIE=… para passar do login)
```

Estrutura:

```
apps/web/          Next.js (App Router): páginas e /api; lib/sentinel/ (limitador, store, alerta, IP)
packages/core/     funções puras: JSON canônico, verificação do registro, detector, oráculo,
                   analisadores (analyzers/), motor de risco (risk/), Lina (lina/), provedores (providers/),
                   decodificador e simulação de transações (wallet/), Sentinel (sentinel/)
registry/          registro.json (payload) + registro.sig.json (assinatura)
fixtures/world/    mundo fictício: domínios (idade, TLS, DMARC), CNPJs (dados da Receita), tokens e carteira de teste
fixtures/casos/    conjunto de casos legítimos e maliciosos (mensagens e transações)
scripts/           gen-keypair.ts, sign-registry.ts, gen-roteiro.ts, gen-metricas.ts, carga.ts, lab.ts
lab/               laboratório: patches das correções e Dockerfile da versão corrigida do Juice Shop
docs/              carga.md, laboratorio.md, roteiro-30-min.md, roteiro-video-3min.md (pitch de 3 min)
```

Variáveis de ambiente (o Next.js lê de `apps/web/.env.local` ou das variáveis do projeto na
Vercel; `vercel env pull apps/web/.env.local` baixa as do projeto): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` e `CLERK_SECRET_KEY`
(contas, Clerk; obrigatórias para `pnpm build` e `pnpm dev`), `PEGAFRAUDE_SESSION_SECRET` (códigos ao vivo), `PEGAFRAUDE_TRUST_PROXY=1` (opcional, só atrás de proxy próprio: aceita `x-forwarded-for`),
`PEGAFRAUDE_CARGA_HOSTS` (opcional, hosts extras exatos para `pnpm carga`), `PEGAFRAUDE_SENTINEL_SALT` (opcional, chave do HMAC dos
IPs), `PEGAFRAUDE_ALERT_WEBHOOK` (opcional, alerta de incidente), `UPSTASH_REDIS_REST_URL` /
`UPSTASH_REDIS_REST_TOKEN` ou `KV_REST_API_URL` / `KV_REST_API_TOKEN` (opcionais, limites e log compartilhado
do Sentinel no Redis).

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

**Se a chave privada vazar** (roteiro também em `/incidente`):

1. `pnpm gen-keypair` gera um par novo; troque `PINNED_KID` e `PINNED_PUBLIC_KEY_HEX` em
   `packages/core/src/registry/public-key.ts` e mova o `kid` antigo para `REVOKED_KIDS`.
2. Aumente `version`, ajuste `issued_at`/`valid_until`, reassine com a chave nova e publique.
3. Daí em diante, qualquer registro assinado com a chave vazada (inclusive um forjado pelo atacante) dá
   `revoked_key` → `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca `OFICIAL`. Guarde a chave nova num cofre de segredos
   (na Vercel, variável de ambiente sensível; fora da demo, um KMS/HSM) e nunca no repositório.

## Créditos

Lina © GLINA — kit oficial para participantes do Hacklab Glina 2026. As poses em `apps/web/public/lina/`
aparecem ao lado das frases da Lina (perigo → alerta, atenção → pensando, baixo → comemorando).

A identidade visual (tema escuro, tipografia Inter e JetBrains Mono, cabeçalho e o layout de `/investigacao`)
vem do protótipo infoscam feito pelo time. Só o visual foi reproduzido: nenhum código, dado ou recurso do
protótipo foi copiado, e tudo o que a tela mostra sai do motor do PegaFraude.

## Licenças

Código do projeto: MIT. Dependências de produção só com licenças permissivas (MIT, Apache-2.0, BSD,
ISC, 0BSD, Unlicense). `viem` (MIT) está fixado na versão exata 2.57.19 e é usado só para decodificar ABI e validar
typed data. O Sentinel usa `@upstash/ratelimit` e `@upstash/redis` (MIT) e, só em desenvolvimento,
`autocannon` (MIT; k6 foi evitado por ser AGPL). Os ícones vêm de `lucide-react` (ISC), fixado na versão
exata 1.73.0. As contas usam `@clerk/nextjs` e `@clerk/localizations` (MIT, com as dependências `@clerk/react`,
`@clerk/shared` e `@clerk/backend`, também MIT, que trazem
`glob-to-regexp` (BSD-2-Clause), `standardwebhooks` (MIT) e `fast-sha256` (Unlicense, domínio público, permissiva)); o Clerk em si é um serviço externo de autenticação, e o código
de interface que ele carrega no navegador (`@clerk/clerk-js`, `@clerk/ui`) também é MIT. As fontes Inter e JetBrains Mono são da SIL Open Font License 1.1 (licença de fonte, não de
código; permite uso e redistribuição) e são baixadas pelo `next/font` no build e servidas pelo próprio site. Exceção a registrar: `caniuse-lite`, usado internamente pelo Next.js, é CC-BY-4.0
(atribuição, não copyleft). O pacote opcional `sharp` do Next.js (binários libvips sob LGPL) é ignorado
via `ignoredOptionalDependencies` em `pnpm-workspace.yaml`. Confira com:

```bash
pnpm licenses list --prod
```

## Declaração de uso de IA

**O produto não usa IA.** Nenhum veredito, risco ou texto da demo é gerado por um modelo de linguagem: os
vereditos saem do registro assinado e de regras determinísticas, e as frases da Lina (PegaFraude Guardian) saem
de modelos fixos e testados (`packages/core/src/lina/templates.ts`). Não há chamada a LLM em tempo de execução.

**Ferramentas de IA usadas para construir o projeto:**

- **Claude Code (Anthropic, modelo Claude Opus), com o BMad Method**, neste repositório: escreveu a maior parte
  do código (núcleo, analisadores, motor de risco, decodificador de transações, Sentinel, páginas), os testes,
  os scripts e a documentação (README, `docs/`), a partir de especificações escritas e aprovadas pela equipe
  (`_bmad-output/implementation-artifacts/spec-*.md`).
- **ChatGPT (OpenAI) e Gemini (Google)**, fora deste repositório, como apoio da equipe em pesquisa e preparação
  (por exemplo: entender o briefing, levantar golpes comuns contra investidores, revisar textos de apresentação).
  _A equipe pode detalhar aqui o uso exato dessas duas ferramentas._

**Como o resultado foi validado:**

- Testes automatizados (`pnpm test`, vitest), incluindo o conjunto de casos legítimos e maliciosos com as metas do
  briefing (detecção ≥ 90%, falsos positivos ≤ 2%, publicadas em `/metricas`), testes de adulteração da cadeia
  de hash, de concorrência do log compartilhado (com um armazenamento falso) e de atualização dos documentos
  gerados; mais `pnpm typecheck` e `pnpm build`, também no CI (`.github/workflows/ci.yml`).
- Cada entrega passou por três revisores de IA independentes (revisão adversarial, caça a casos-limite e
  lacunas de verificação), e os achados foram triados e corrigidos antes do merge. A triagem completa da
  entrega mais recente está na seção "Review Triage Log" de
  `_bmad-output/implementation-artifacts/spec-entrega-sentinel-compartilhado.md`.
- Revisão humana: a equipe definiu a intenção de cada especificação, aprovou cada uma antes da implementação e
  aprovou cada pull request antes do merge. Decisões de arquitetura e de segurança (fail-closed, registro
  assinado, nada de dados pessoais nos logs, licenças só permissivas) são da equipe.
