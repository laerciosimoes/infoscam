# Laboratório: resultados antes e depois

Gerado por `pnpm lab` em 2026-12-02T21:58:10.125Z. Não edite à mão.

## Versão examinada

- Aplicação de treino: OWASP Juice Shop **v19.2.1** (MIT), commit `8d112d6`, imagem `bkimminich/juice-shop@sha256:b3450d951d98b607805b21a4b9b4da7451b334c804ad93a79fcee490b3a7c5ad`.
- Versão corrigida: imagem local `pegafraude-lab:corrigido` (`sha256:a1c48d48c333`), de `lab/Dockerfile.corrigido` sobre o mesmo digest.
- Patches: `01-idor-cesta.patch` (sha256 `c5bedfaad4e1`), `02-sqli-login.patch` (sha256 `8e59697d50bc`), `03-sessao-jwt-estrito.patch` (sha256 `c371a9149bd3`), `03b-sessao-expiracao.patch` (sha256 `9c19160d19fd`), `04-segredo-jwt.patch` (sha256 `fa2381d6d227`).
- PegaFraude: commit `3b6ada7`.
- Alvos: `http://127.0.0.1:3001` (antes) e `http://127.0.0.1:3002` (depois), só na máquina local.

## Resultados

| Falha | Teste | Tipo | Antes | Depois |
|---|---|---|---|---|
| controle | Login legítimo com e-mail e senha | uso legítimo | 🟢 funciona (HTTP 200, token emitido) | 🟢 funciona (HTTP 200, token emitido) |
| F1 | Dono abre a própria cesta | uso legítimo | 🟢 funciona (HTTP 200) | 🟢 funciona (HTTP 200) |
| F1 | Usuário comum abre /rest/basket/1 (cesta do admin) | ataque | 🔴 explorável (HTTP 200, cesta do UserId 1) | 🟢 bloqueado (HTTP 403) |
| F2 | Login com e-mail `' OR 1=1--` | ataque | 🔴 explorável (HTTP 200, entrou como admin@juice-sh.op) | 🟢 bloqueado (HTTP 401) |
| F2 | Login com e-mail `admin@juice-sh.op'--` (comenta a senha) | ataque | 🔴 explorável (HTTP 200) | 🟢 bloqueado (HTTP 401) |
| F3 | Token emitido no login tem prazo de validade (`exp`) de no máximo 6 h | ataque | 🔴 explorável (sem `exp`: o token nunca vence) | 🟢 bloqueado (vence em 60 min) |
| F3 | Token de admin sem assinatura (`alg: none`) em /api/Users | ataque | 🔴 explorável (HTTP 200) | 🟢 bloqueado (HTTP 401) |
| F3 | Token vencido há 1 h, com assinatura válida, em /api/Users | ataque | 🟢 bloqueado (HTTP 401) | 🟢 bloqueado (HTTP 401) |
| F3 | Token legítimo do login em rota autenticada | uso legítimo | 🟢 funciona (HTTP 200) | 🟢 funciona (HTTP 200) |
| F4 | Token de admin assinado com a chave privada publicada no código-fonte | ataque | 🔴 explorável (HTTP 200) | 🟢 bloqueado (HTTP 401) |

**Resultado: OK.** Todo ataque marcado como falha se reproduz no "antes" e é bloqueado no "depois"; os usos legítimos continuam funcionando.

O token vencido já era recusado no "antes": ele entra como teste de regressão da F3, para a correção não afrouxar a expiração.
