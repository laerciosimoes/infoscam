# Relatório de Segurança — InfoScam Security Lab

<!-- Gerado por `pnpm gen-lab` a partir de packages/security-lab. Não edite à mão. -->

> **Alvo isolado:** Aurora Ledger Bridge (cópia local isolada em memória · dados 100% sintéticos)
> **Referência:** `2026-12-02T12:00:00.000Z` · **Falhas reproduzidas antes:** 6/6 · **Corrigidas e validadas depois:** 6/6

Este laboratório executa em memória uma cópia isolada do serviço convencional off-chain (**Aurora Ledger Bridge**) em duas variantes — **v0-vulnerável** e **v1-corrigida (`hardened`)** — demonstrando reprodução, impacto, causa raiz, correção aplicada e validação automatizada de regressão segundo CWE e OWASP ASVS 5.0.

## Matriz de Ameaças e Sumário Antes / Depois

| ID | Vulnerabilidade | CVSS | CWE | OWASP ASVS 5.0 | Severidade | Antes (Vulnerável) | Depois (Corrigida) |
|----|-----------------|------|-----|----------------|------------|--------------------|--------------------|
| LAB-02 | Injeção em filtro de consulta de ordens off-chain | 9.8 | CWE-89 / CWE-943 | OWASP ASVS V1.2 / V5.3 | Alta | EXPLORADA | BLOQUEADA + REGRESSÃO OK |
| LAB-03 | Segredo hardcoded, hash SHA-256 sem salt e emissão admin sem MFA | 9.4 | CWE-798 / CWE-916 / CWE-306 | OWASP ASVS V6.2 / V13.3 | Crítica | EXPLORADA | BLOQUEADA + REGRESSÃO OK |
| LAB-01 | Controle de acesso quebrado (IDOR / BOLA) em carteira de cotas | 8.8 | CWE-639 | OWASP ASVS V8.2 | Crítica | EXPLORADA | BLOQUEADA + REGRESSÃO OK |
| LAB-04 | Aceitação de sessão expirada e token revogado após logout | 8.1 | CWE-613 | OWASP ASVS V7.2 / V7.4 | Alta | EXPLORADA | BLOQUEADA + REGRESSÃO OK |
| LAB-06 | Vazamento de senha, token e CPF em logs mutáveis sem cadeia | 7.8 | CWE-532 / CWE-117 | OWASP ASVS V16.2 / OWASP Logging Cheat Sheet | Alta | EXPLORADA | BLOQUEADA + REGRESSÃO OK |
| LAB-05 | Ausência de limite de requisições (força bruta no login) | 7.5 | CWE-307 | OWASP ASVS V2.4 | Média | EXPLORADA | BLOQUEADA + REGRESSÃO OK |

## Detalhamento Técnico e Evidências de Regressão

### LAB-02 — Injeção em filtro de consulta de ordens off-chain
- **Classificação:** CVSS **9.8** · CWE-89 / CWE-943 · OWASP ASVS V1.2 / V5.3 · Severidade **Alta**
- **Componente:** Aurora Ledger Bridge · GET /bridge/orders?q=...
- **Causa raiz:** O filtro de busca avaliava predicados concatenados a partir da entrada do usuário, permitindo bypass booleano ("' OR '1'='1").
- **Impacto:** Vazamento de todas as ordens financeiras off-chain de outros investidores (ativos, valores e identificadores).
- **Evidência antes (vulnerável):** HTTP 200: payload "' OR '1'='1" retornou 3 ordens incluindo terceiros.
- **Remediação aplicada:** Validação com esquema Zod restritivo (somente alfanumérico/hífen) e consulta parametrizada obrigatoriamente escopada ao investorId da sessão.
- **Evidência depois (corrigida):** HTTP 400 (parâmetro de busca inválido); busca válida "ORD-1001" retornou 1 ordem própria.

### LAB-03 — Segredo hardcoded, hash SHA-256 sem salt e emissão admin sem MFA
- **Classificação:** CVSS **9.4** · CWE-798 / CWE-916 / CWE-306 · OWASP ASVS V6.2 / V13.3 · Severidade **Crítica**
- **Componente:** Aurora Ledger Bridge · Auth & Admin Mint
- **Causa raiz:** Chave de assinatura da bridge chumbada no código-fonte, senhas guardadas com SHA-256 puro sem salt e operação crítica de emissão de cotas sem segundo fator.
- **Impacto:** Qualquer pessoa com acesso ao código podia forjar tokens de sessão e, com uma senha vazada de admin, emitir cotas indevidas na blockchain.
- **Evidência antes (vulnerável):** HTTP 200: emissão de 50.000 cotas sem MFA; segredo hardcoded e hash SHA-256 sem salt.
- **Remediação aplicada:** Injeção obrigatória de segredo externo (fail-closed), hashing scrypt com salt aleatório de 16 bytes + timingSafeEqual e exigência de TOTP válido em ações administrativas.
- **Evidência depois (corrigida):** HTTP 403 sem TOTP; HTTP 200 com MFA válido; scrypt+salt e segredo externo.

### LAB-01 — Controle de acesso quebrado (IDOR / BOLA) em carteira de cotas
- **Classificação:** CVSS **8.8** · CWE-639 · OWASP ASVS V8.2 · Severidade **Crítica**
- **Componente:** Aurora Ledger Bridge · GET/POST /bridge/wallets/:investorId
- **Causa raiz:** O endpoint aceitava o parâmetro investorId enviado pelo cliente sem verificar se o titular autenticado da sessão correspondia ao dono da conta.
- **Impacto:** Um investidor autenticado conseguia consultar dados de outro perfil e redirecionar o endereço de recebimento de cotas para uma carteira de terceiro.
- **Evidência antes (vulnerável):** HTTP 200: investidor Ana alterou a carteira de Bruno para 0x9999…9999 sem bloqueio.
- **Remediação aplicada:** Aplicação de verificação estrita de ownership (session.userId === investorId) ou papel admin explícito, negando com HTTP 403 e registrando acesso indevido.
- **Evidência depois (corrigida):** HTTP 403 (acesso negado: somente o próprio titular pode alterar a carteira); consulta própria de Ana manteve HTTP 200.

### LAB-04 — Aceitação de sessão expirada e token revogado após logout
- **Classificação:** CVSS **8.1** · CWE-613 · OWASP ASVS V7.2 / V7.4 · Severidade **Alta**
- **Componente:** Aurora Ledger Bridge · Validador de Sessão
- **Causa raiz:** O validador conferia apenas a assinatura do token, ignorando o campo expiresAtMs e não mantendo lista de JTIs revogados.
- **Impacto:** Tokens roubados ou encerrados via logout continuavam válidos indefinidamente para operar na bridge.
- **Evidência antes (vulnerável):** HTTP 200: token após logout e +10 min de expiração continuou aceito.
- **Remediação aplicada:** Verificação obrigatória de relógio (nowMs < token.expiresAtMs), recusa em tempo constante e lista de revogação por jti no logout.
- **Evidência depois (corrigida):** HTTP 401 (sessão inválida ou expirada); sessão ativa manteve HTTP 200.

### LAB-06 — Vazamento de senha, token e CPF em logs mutáveis sem cadeia
- **Classificação:** CVSS **7.8** · CWE-532 / CWE-117 · OWASP ASVS V16.2 / OWASP Logging Cheat Sheet · Severidade **Alta**
- **Componente:** Aurora Ledger Bridge · Logger de Auditoria
- **Causa raiz:** O logger gravava payloads brutos contendo senhas, tokens e CPF sem mascaramento e em lista mutável sem encadeamento criptográfico.
- **Impacto:** Exposição de dados sensíveis (LGPD) em logs e possibilidade de apagar ou editar entradas sem detecção.
- **Evidência antes (vulnerável):** Senha bruta e CPF expostos no log sem máscara e sem cadeia SHA-256 (integridade=false).
- **Remediação aplicada:** Redação de segredos, mascaramento via maskPii (InfoScam Sentinel) e encadeamento SHA-256 verificável em toda linha de log.
- **Evidência depois (corrigida):** Segredos redatados, CPF mascarado via maskPii e cadeia SHA-256 íntegra (integridade=true).

### LAB-05 — Ausência de limite de requisições (força bruta no login)
- **Classificação:** CVSS **7.5** · CWE-307 · OWASP ASVS V2.4 · Severidade **Média**
- **Componente:** Aurora Ledger Bridge · POST /bridge/login
- **Causa raiz:** O endpoint de autenticação não limitava tentativas falhas por IP nem por conta.
- **Impacto:** Ataques automatizados de credential stuffing e força bruta podiam testar milhares de senhas por minuto sem bloqueio.
- **Evidência antes (vulnerável):** 7/7 tentativas seguidas aceitas sem bloqueio (nenhum 429 retornado).
- **Remediação aplicada:** Rate limit por IP e por conta na janela de 60 s com resposta HTTP 429 e cabeçalho Retry-After.
- **Evidência depois (corrigida):** 6ª e 7ª tentativas bloqueadas com HTTP 429 + Retry-After; outro IP legítimo manteve HTTP 200.
