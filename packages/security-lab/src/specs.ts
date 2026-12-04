import type { LabFindingSpec } from './types';

export const LAB_FINDINGS: readonly LabFindingSpec[] = [
  {
    id: 'LAB-01',
    titulo: 'Controle de acesso quebrado (IDOR / BOLA) em carteira de cotas',
    cwe: 'CWE-639',
    asvs: 'OWASP ASVS V8.2',
    cvss: 8.8,
    severidade: 'Crítica',
    componente: 'Aurora Ledger Bridge · GET/POST /bridge/wallets/:investorId',
    causaRaiz:
      'O endpoint aceitava o parâmetro investorId enviado pelo cliente sem verificar se o titular autenticado da sessão correspondia ao dono da conta.',
    impacto:
      'Um investidor autenticado conseguia consultar dados de outro perfil e redirecionar o endereço de recebimento de cotas para uma carteira de terceiro.',
    remediacao:
      'Aplicação de verificação estrita de ownership (session.userId === investorId) ou papel admin explícito, negando com HTTP 403 e registrando acesso indevido.',
    trechoVulneravel: 'const target = req.investorId; wallets.set(target, newWallet);',
    trechoCorrigido: 'if (session.role !== "admin" && session.userId !== investorId) return 403;',
  },
  {
    id: 'LAB-02',
    titulo: 'Injeção em filtro de consulta de ordens off-chain',
    cwe: 'CWE-89 / CWE-943',
    asvs: 'OWASP ASVS V1.2 / V5.3',
    cvss: 9.8,
    severidade: 'Alta',
    componente: 'Aurora Ledger Bridge · GET /bridge/orders?q=...',
    causaRaiz:
      'O filtro de busca avaliava predicados concatenados a partir da entrada do usuário, permitindo bypass booleano ("\' OR \'1\'=\'1").',
    impacto:
      'Vazamento de todas as ordens financeiras off-chain de outros investidores (ativos, valores e identificadores).',
    remediacao:
      'Validação com esquema Zod restritivo (somente alfanumérico/hífen) e consulta parametrizada obrigatoriamente escopada ao investorId da sessão.',
    trechoVulneravel: 'if (query.includes("\'1\'=\'1")) return allOrders;',
    trechoCorrigido: 'const safeQ = querySchema.parse(query); return orders.filter(o => o.investorId === session.userId && ...);',
  },
  {
    id: 'LAB-03',
    titulo: 'Segredo hardcoded, hash SHA-256 sem salt e emissão admin sem MFA',
    cwe: 'CWE-798 / CWE-916 / CWE-306',
    asvs: 'OWASP ASVS V6.2 / V13.3',
    cvss: 9.4,
    severidade: 'Crítica',
    componente: 'Aurora Ledger Bridge · Auth & Admin Mint',
    causaRaiz:
      'Chave de assinatura da bridge chumbada no código-fonte, senhas guardadas com SHA-256 puro sem salt e operação crítica de emissão de cotas sem segundo fator.',
    impacto:
      'Qualquer pessoa com acesso ao código podia forjar tokens de sessão e, com uma senha vazada de admin, emitir cotas indevidas na blockchain.',
    remediacao:
      'Injeção obrigatória de segredo externo (fail-closed), hashing scrypt com salt aleatório de 16 bytes + timingSafeEqual e exigência de TOTP válido em ações administrativas.',
    trechoVulneravel: 'const SECRET = "aurora-hardcoded-dev-secret"; createHash("sha256").update(pw);',
    trechoCorrigido: 'scryptSync(pw, salt, 32) + timingSafeEqual + verifyLiveCode(mfaCode, ...)',
  },
  {
    id: 'LAB-04',
    titulo: 'Aceitação de sessão expirada e token revogado após logout',
    cwe: 'CWE-613',
    asvs: 'OWASP ASVS V7.2 / V7.4',
    cvss: 8.1,
    severidade: 'Alta',
    componente: 'Aurora Ledger Bridge · Validador de Sessão',
    causaRaiz:
      'O validador conferia apenas a assinatura do token, ignorando o campo expiresAtMs e não mantendo lista de JTIs revogados.',
    impacto:
      'Tokens roubados ou encerrados via logout continuavam válidos indefinidamente para operar na bridge.',
    remediacao:
      'Verificação obrigatória de relógio (nowMs < token.expiresAtMs), recusa em tempo constante e lista de revogação por jti no logout.',
    trechoVulneravel: 'return token.sig === sign(token); // ignora expiracao e logout',
    trechoCorrigido: 'if (revokedJtis.has(token.jti) || nowMs >= token.expiresAtMs) return 401;',
  },
  {
    id: 'LAB-05',
    titulo: 'Ausência de limite de requisições (força bruta no login)',
    cwe: 'CWE-307',
    asvs: 'OWASP ASVS V2.4',
    cvss: 7.5,
    severidade: 'Média',
    componente: 'Aurora Ledger Bridge · POST /bridge/login',
    causaRaiz:
      'O endpoint de autenticação não limitava tentativas falhas por IP nem por conta.',
    impacto:
      'Ataques automatizados de credential stuffing e força bruta podiam testar milhares de senhas por minuto sem bloqueio.',
    remediacao:
      'Rate limit por IP e por conta na janela de 60 s com resposta HTTP 429 e cabeçalho Retry-After.',
    trechoVulneravel: '// nenhuma checagem de tentativas por IP ou conta',
    trechoCorrigido: 'if (!limiter.hit(`${ip}:${email}`, 5, 60_000, nowMs).success) return 429;',
  },
  {
    id: 'LAB-06',
    titulo: 'Vazamento de senha, token e CPF em logs mutáveis sem cadeia',
    cwe: 'CWE-532 / CWE-117',
    asvs: 'OWASP ASVS V16.2 / OWASP Logging Cheat Sheet',
    cvss: 7.8,
    severidade: 'Alta',
    componente: 'Aurora Ledger Bridge · Logger de Auditoria',
    causaRaiz:
      'O logger gravava payloads brutos contendo senhas, tokens e CPF sem mascaramento e em lista mutável sem encadeamento criptográfico.',
    impacto:
      'Exposição de dados sensíveis (LGPD) em logs e possibilidade de apagar ou editar entradas sem detecção.',
    remediacao:
      'Redação de segredos, mascaramento via maskPii (InfoScam Sentinel) e encadeamento SHA-256 verificável em toda linha de log.',
    trechoVulneravel: 'logs.push({ detail: `login ${email} pw=${password} cpf=${cpf}` });',
    trechoCorrigido: 'logs.push(chainEvent(lastHash, { detail: maskPii(redacted) }));',
  },
];
