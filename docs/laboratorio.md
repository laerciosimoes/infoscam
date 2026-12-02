# Laboratório: falhas reproduzidas, corrigidas e testadas

Fase 3 do Desafio 10 ("Não caia no golpe nem deixe invadir"). Resultados da última execução:
[`laboratorio-resultados.md`](laboratorio-resultados.md) (gerado por `pnpm lab`, com a versão do código examinada).

## Escopo e autorização

- **Aplicação de treino substituta.** Até esta entrega a organização não publicou um pacote de laboratório para o
  time. Seguindo o material de apoio do desafio ("se não houver pacote fornecido pela organização, documente uma
  aplicação de treino escolhida como substituta"), usamos o **OWASP Juice Shop v19.2.1** (licença MIT), aplicação
  deliberadamente vulnerável feita para treinamento. Se o pacote oficial for publicado, o mesmo método (patch por
  falha + teste antes/depois) se aplica a ele.
- **Só cópia local e isolada.** Os dois contêineres escutam apenas em `127.0.0.1` (portas 3001 e 3002). O script
  `scripts/lab.ts` tem as URLs fixas nesses endereços e não aceita outro alvo. Nenhum sistema da GLINA, do Hacklab ou
  de terceiros foi testado, varrido ou acessado.
- **Dados e segredos descartáveis.** As contas são criadas pelo próprio teste dentro do contêiner e somem com ele. O
  par de chaves da versão corrigida é gerado na hora em `lab/.segredos/` (fora do git) e só serve para o laboratório.
  A chave "vazada" usada no teste F4 não fica neste repositório: o script a lê da imagem original do Juice Shop.
- **Versão examinada.** Imagem `bkimminich/juice-shop@sha256:b3450d95…c5ad` (v19.2.1, commit `8d112d6`). A versão
  corrigida (`lab/Dockerfile.corrigido`) parte **do mesmo digest** e só troca os arquivos tocados pelos patches de
  `lab/patches/`. O relatório registra o sha256 de cada patch e o commit do InfoScam (repositório pegafraude).

## Como rodar

Requisitos: Docker e pnpm.

```bash
pnpm lab            # constrói a imagem corrigida, sobe antes (3001) e depois (3002), testa os dois e grava o relatório
pnpm lab --manter   # idem, mas deixa os contêineres no ar para explorar no navegador
```

O comando sai com 1 se um ataque **não** se reproduzir no "antes" (o teste não estaria provando nada), se continuar
funcionando no "depois", ou se um uso legítimo quebrar no "depois" (login, abrir a própria cesta, usar o token do
login). Esse último ponto já pegou uma regressão de verdade durante o trabalho: veja F3.

## Matriz de ameaças

| # | Ameaça (material do desafio) | Falha no laboratório | Controle ASVS 5.0.0 | Antes | Depois |
|---|------------------------------|----------------------|---------------------|-------|--------|
| F1 | Acesso indevido a outro perfil | IDOR: `GET /rest/basket/:id` devolve a cesta de qualquer usuário | 8.2.2 (L1), 8.3.1 (L1) | explorável | bloqueado (403) |
| F2 | Entrada não validada | SQL injection no login (`' OR 1=1--` entra como admin) | 1.2.4 (L1) | explorável | bloqueado (401) |
| F3 | Sessão expirada | Token do login **sem `exp`** (nunca vence) e token **sem assinatura** (`alg: none`) aceito | 9.1.1, 9.1.2, 9.2.1 (L1); 7.3.2 (L2) | explorável | bloqueado (401); sessão de 60 min |
| F4 | Segredo exposto no código | Chave privada RSA do JWT escrita em `lib/insecurity.ts`: qualquer um forja token de admin | 13.3.1 (L2) | explorável | bloqueado (401) |

Os IDs foram conferidos no texto da ASVS 5.0.0 (`OWASP/ASVS`, tag `v5.0.0`, pasta `5.0/en`), consultado em
02/12/2026. A tabela liga cada controle a uma evidência de antes e depois. **Não é uma certificação ASVS**: só
verificamos esses controles, nessas rotas, e o Juice Shop continua cheio de outras falhas de propósito (veja
[Limites](#limites)).

## F1. Cesta de outra pessoa (IDOR)

- **Reprodução.** Crie uma conta, faça login e chame `GET /rest/basket/1` com o próprio token. Volta `200` com a cesta
  do `UserId 1` (o admin), com os produtos dela.
- **Impacto.** Qualquer usuário autenticado lê a cesta de qualquer outro trocando um número na URL: dados de compra
  de terceiros. É a mesma classe de falha que, numa corretora, mostraria a carteira de outro investidor.
- **Causa.** `routes/basket.ts` busca `BasketModel.findOne({ where: { id } })` só pelo id da URL, sem conferir o dono.
  A autenticação existe, mas a autorização por objeto não.
- **Correção** (`lab/patches/01-idor-cesta.patch`). O dono vem da sessão registrada no servidor no login
  (`authenticatedUsers.from(req)`), nunca de um parâmetro da requisição, e a consulta passa a ser
  `where: { id, UserId: dono }`. Sessão desconhecida: `401`. Cesta de outro: `403`, sem revelar se ela existe.
- **Teste de regressão.** "Usuário comum abre /rest/basket/1" deve dar `403`, e "Dono abre a própria cesta" deve
  continuar `200`.

## F2. SQL injection no login

- **Reprodução.** `POST /rest/user/login` com `{"email": "' OR 1=1--", "password": "qualquer"}` volta `200` e um token
  de `admin@juice-sh.op`. `admin@juice-sh.op'--` também entra, porque comenta a checagem da senha.
- **Impacto.** Tomada da conta de administrador sem senha. Com o mesmo ponto de injeção dá para ler outras tabelas.
- **Causa.** `routes/login.ts` monta o SQL concatenando o e-mail digitado:
  `` `SELECT * FROM Users WHERE email = '${req.body.email}' AND password = '…'` ``.
- **Correção** (`02-sqli-login.patch`). Parâmetros ligados (`email = $1 AND password = $2` com `bind`), como na
  correção de referência do próprio Juice Shop, mais validação de tipo e tamanho (e-mail de 1 a 254 caracteres, senha
  até 1.024; fora disso, a mesma resposta genérica de credenciais inválidas).
- **Teste de regressão.** As duas entradas maliciosas devem dar `401`, e o login legítimo deve continuar emitindo
  token.

## F3. Sessão que não vence e token sem assinatura

- **Reprodução.**
  1. Faça login e decodifique o payload do token: só tem `status`, `data` e `iat`. **Não há `exp`: o token vale
     para sempre.**
  2. Monte um token com cabeçalho `{"alg": "none"}`, payload de admin e assinatura vazia (`xxx.yyy.`). `GET /api/Users`
     com ele volta `200` e a lista de todos os usuários.
- **Impacto.** (1) Um token roubado (XSS, log, máquina compartilhada) nunca perde a validade. (2) Qualquer um vira
  admin sem chave nenhuma.
- **Causa.** O Juice Shop fixa bibliotecas antigas de propósito: `jsonwebtoken@0.4.0` e `express-jwt@0.1.3`.
  (1) O código pede `expiresIn: '6h'`, mas a 0.4.0 só entende `expiresInMinutes`: a opção é ignorada em silêncio.
  (2) A verificação aceita o algoritmo declarado no próprio token, inclusive `none`.
- **Correção** (`03-sessao-jwt-estrito.patch` e `03b-sessao-expiracao.patch`). Uma única função `verifyStrict`, usada
  em `isAuthorized`, `verify`, `updateAuthenticatedUsers` e no chatbot, que aceita **só `RS256`** com assinatura
  conferida por `node:crypto` contra a chave pública fixa e **exige `exp` no futuro**. A emissão passa a usar
  `expiresInMinutes: 60` (sessão absoluta de 60 minutos).
- **Regressão que o teste pegou.** A primeira versão da correção só endurecia a verificação. O teste de uso
  legítimo falhou no "depois" ("Dono abre a própria cesta" e "Token legítimo" com `401`): como os tokens do login
  saíam sem `exp`, a verificação estrita recusava todos. Foi assim que descobrimos o problema (1), que não aparecia
  em nenhum scanner. A correção da emissão entrou no patch `03b`.
- **Testes de regressão.** O token do login tem `exp` e dura no máximo 6 h (hoje, 60 min); token `alg: none` → `401`;
  token **vencido** com assinatura válida → `401` (já era recusado no "antes" e continua sendo um teste, para a
  correção não afrouxar a expiração); token legítimo → `200`.

## F4. Chave privada no código-fonte

- **Reprodução.** A chave privada RSA que assina os JWT está escrita em `lib/insecurity.ts` (e publicada no GitHub).
  Assine com ela um token `{"data": {"id": 1, "role": "admin"}, "exp": …}` e chame `GET /api/Users`: `200`.
- **Impacto.** Quem lê o código (repositório público, imagem Docker, vazamento) forja a identidade de qualquer
  usuário, inclusive do admin, sem precisar de senha nem de falha alguma. Corrigir F2 e F3 não adianta enquanto a
  chave for pública.
- **Causa.** Segredo no código (`const privateKey = '-----BEGIN RSA PRIVATE KEY-----…'`) e chave pública lida de um
  arquivo do repositório.
- **Correção** (`04-segredo-jwt.patch`).
  1. **Revogar e trocar:** a chave publicada é considerada comprometida. A versão corrigida usa um par novo, gerado
     por `pnpm lab` em `lab/.segredos/`.
  2. **Fora do código:** as duas chaves são lidas de arquivos indicados por `JUICE_JWT_PRIVATE_KEY_FILE` e
     `JUICE_JWT_PUBLIC_KEY_FILE`, montados no contêiner como somente leitura. Sem eles o servidor **não sobe**
     (fail-closed), em vez de voltar para a chave antiga.
  3. **A chave não entra neste repositório:** antes dos patches, o Dockerfile troca a linha da chave publicada por um
     marcador (`sed`), e o patch `04` parte desse marcador. Nenhum arquivo do InfoScam contém a chave, nem como
     linha removida de um diff.
  4. **Trava no build:** `lab/Dockerfile.corrigido` falha se a string `BEGIN RSA PRIVATE KEY` aparecer em `lib/`,
     `routes/` ou no JavaScript compilado. Essa trava pegou um caso real: o `patch` com fuzz deixou um
     `lib/insecurity.ts.orig` com a chave antiga, que iria parar na imagem. Agora os patches são aplicados com
     `--fuzz=0 --no-backup-if-mismatch`.
- **Teste de regressão.** Um token de admin assinado com a chave publicada deve dar `401`.
- **Produção.** No laboratório, o "cofre" é um diretório local fora do git. Em produção, use um gerenciador de
  segredos (ASVS 13.3.1), com acesso mínimo e rotação documentada. Trocar a chave invalida todas as sessões
  emitidas com a anterior, e é isso que se quer depois de um vazamento.

## Registro de eventos (OWASP Logging Cheat Sheet)

As correções não registram tokens, senhas nem o corpo do login. As respostas de erro são genéricas ("Sessão
inválida ou expirada", "Acesso negado a esta cesta") e não dizem qual verificação falhou nem se o objeto existe.
O InfoScam segue a mesma regra no próprio Sentinel (IP só como HMAC, CPF/CNPJ/e-mail mascarados, texto digitado
nunca no log). No laboratório não adicionamos log de falhas de autenticação e autorização (ASVS 16.3.1 e 16.3.2,
nível 2): fica como próximo passo.

## Limites

- **Correções pontuais.** Cada patch fecha a falha descrita nas rotas testadas. O Juice Shop tem dezenas de outras
  falhas intencionais que não foram tocadas, por exemplo: o IDOR continua em `/api/BasketItems` e em
  `/rest/basket/:id/checkout`; `/api/Users` lista todos os usuários para qualquer pessoa logada; a senha usa MD5
  sem salt; o HMAC de `lib/insecurity.ts` também tem um segredo fixo no código.
- **Sem logout no servidor.** O Juice Shop não tem rota de logout: "sair" só apaga o token no navegador. Com a F3
  o token deixa de ser eterno, mas continua valendo até vencer (60 min) depois do "sair" (ASVS 7.4.1, não
  corrigido).
- **Patches sobre o compilado.** A versão corrigida recompila só os 4 arquivos alterados (`transpileModule`, sem
  checagem de tipos). O comportamento é verificado pelos testes de ponta a ponta, não pelo typecheck do Juice Shop.
- **Limite de requisições e carga** foram testados no próprio InfoScam (Sentinel, [`carga.md`](carga.md)), não no
  Juice Shop. Limite de requisições é uma camada de defesa, não promessa contra qualquer ataque de
  indisponibilidade.
