# PegaFraude

Verificador público para o investidor conferir, em segundos, se um link, CNPJ, chave Pix, carteira,
código de sessão ou uma mensagem inteira é **oficial**, comparando com um registro oficial assinado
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
  EVM e códigos `PF-123456`, tanto num valor solto quanto numa mensagem inteira colada.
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
| Carteira e transação | 15 (sem sinais ainda) |

| Faixa | Pontos | Mensagem |
|-------|--------|----------|
| `baixo` | 0–29 | Nenhum sinal relevante. Mesmo assim, só é oficial o que consta no registro. |
| `atencao` | 30–69 | Alguns sinais estranhos. Confirme por um canal oficial antes de continuar. |
| `perigo` | 70–100 | Alta chance de golpe. Não pague, não assine e não informe dados. |

Regras decisivas:

- **Regra 1:** pedido de palavras de recuperação (seed phrase) ou senha de carteira = `perigo`, sempre.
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
esperada. O teste `packages/core/test/casos.test.ts` calcula a taxa de detecção (malicioso com faixa
`atencao` ou `perigo`) e a de falsos positivos (legítimo com faixa diferente de `baixo`) e exige
detecção ≥ 90% e falsos positivos ≤ 2% (meta do briefing). As métricas aparecem em todo `pnpm test`;
para ver só elas:

```bash
pnpm --filter @pegafraude/core exec vitest run test/casos.test.ts
```

### Páginas e API

| Rota | O que faz |
|------|-----------|
| `/` | Página inicial |
| `/verificar` | Caixa única, botões de exemplo, resumo da Lina, vereditos, faixa de risco e motivos por item |
| `/oficial` | Baixa o registro e verifica a assinatura **no navegador** com a chave fixada |
| `GET /api/registro` | Payload + assinatura (`{ payload, signature }`) |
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
                   analisadores (analyzers/), motor de risco (risk/), Lina (lina/), provedores (providers/)
registry/          registro.json (payload) + registro.sig.json (assinatura)
fixtures/world/    mundo fictício: domínios (idade, TLS, DMARC) e CNPJs (dados da Receita)
fixtures/casos/    conjunto de casos legítimos e maliciosos
scripts/           gen-keypair.ts, sign-registry.ts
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
ou se a chave não corresponder à chave pública fixada. O registro atual vale de 28/11/2026 a 28/12/2026
(30 dias, cobrindo a cerimônia de 07/12). Depois disso o sistema responde `NAO_FOI_POSSIVEL_CONFIRMAR` até
ser reassinado com novas datas.

## Licenças

Código do projeto: MIT. Dependências de produção só com licenças permissivas (MIT, Apache-2.0, BSD,
ISC, 0BSD). Exceção a registrar: `caniuse-lite`, usado internamente pelo Next.js, é CC-BY-4.0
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
