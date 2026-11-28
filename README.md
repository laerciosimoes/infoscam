# PegaFraude

Verificador público para o investidor conferir, em segundos, se um link, CNPJ, chave Pix, carteira,
código de sessão ou uma mensagem inteira é **oficial**, comparando com um registro oficial assinado
digitalmente (Ed25519). Demonstração do Hacklab GLINA, Desafio 10. A demo abre direto no navegador:
sem login, sem conta, sem instalar nada. Em `/verificar` a consulta é feita pelo servidor (`/api/verificar`);
a conferência da assinatura que não depende do servidor fica em `/oficial`, executada no seu navegador.

> **Todos os dados são fictícios.** A empresa "Aurora Investimentos S.A. (fictícia)", os domínios
> `.example`, o CNPJ `12.345.678/0001-95` (dígitos verificadores válidos, mas inventado), as chaves Pix,
> as carteiras/contratos (estilo Sepolia testnet) e os códigos de sessão existem só para a demonstração.

## Como funciona

- **Oráculo fail-closed.** Um item só é `OFICIAL` se estiver no registro **e** a assinatura conferir com a
  chave pública fixada no código **e** o registro estiver dentro da validade. Assinatura inválida,
  registro vencido ou qualquer erro resultam em `NAO_FOI_POSSIVEL_CONFIRMAR`, nunca em `OFICIAL`.
- **Chave pública fixada** em `packages/core/src/registry/public-key.ts`. O navegador não confia em chave
  servida junto com o registro.
- **Assinatura sobre JSON canônico** (chaves ordenadas, sem espaços) do payload `registry/registro.json`.
- **Uma caixa só.** O detector reconhece links, CNPJ, Pix (e-mail, telefone, chave aleatória), carteiras
  EVM e códigos `PF-123456`, tanto num valor solto quanto numa mensagem inteira colada.
- Nenhuma pontuação numérica de risco é exposta nas respostas públicas.

### Páginas e API

| Rota | O que faz |
|------|-----------|
| `/` | Página inicial |
| `/verificar` | Caixa única, botões de exemplo, vereditos por item |
| `/oficial` | Baixa o registro e verifica a assinatura **no navegador** com a chave fixada |
| `GET /api/registro` | Payload + assinatura (`{ payload, signature }`) |
| `POST /api/verificar` | `{ "entrada": "..." }` (até 5.000 caracteres) → `{ itens, registro, mensagem? }` |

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
packages/core/     funções puras: JSON canônico, verificação do registro, detector, oráculo
registry/          registro.json (payload) + registro.sig.json (assinatura)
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
