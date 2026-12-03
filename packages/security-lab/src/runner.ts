import { randomBytes } from 'node:crypto';
import { currentWindow, sessionCode } from '@infoscam/core';
import { createHardenedBridge } from './hardened';
import { LAB_FINDINGS } from './specs';
import type { LabFindingSpec, LabReport, LabScenarioResult, LabSingleExecutionResult } from './types';
import { createVulnerableBridge } from './vulnerable';

const NOW_MS = Date.parse('2026-12-02T12:00:00Z');

function runAllScenarios(nowMs = NOW_MS): LabScenarioResult[] {
  const bridgeSecret = randomBytes(32);
  const adminMfaSecret = randomBytes(32);
  const vuln = createVulnerableBridge();
  const sec = createHardenedBridge({ bridgeSecret, adminMfaSecret });

  const vAna = vuln.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '198.51.100.1', nowMs }).data!.token;
  const sAna = sec.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '198.51.100.1', nowMs }).data!.token;
  const vAdm = vuln.login({ email: 'admin@aurora-investimentos.example', password: 'AdminBridge!2026', ip: '198.51.100.2', nowMs }).data!.token;
  const sAdm = sec.login({ email: 'admin@aurora-investimentos.example', password: 'AdminBridge!2026', ip: '198.51.100.2', nowMs }).data!.token;

  // LAB-01: IDOR / BOLA
  const idorBefore = vuln.updateWallet(vAna, 'inv-bruno', '0x9999999999999999999999999999999999999999', nowMs);
  const idorAfter = sec.updateWallet(sAna, 'inv-bruno', '0x9999999999999999999999999999999999999999', nowMs);
  const ownAfter = sec.getWallet(sAna, 'inv-ana', nowMs);

  // LAB-02: Injection in order search
  const injBefore = vuln.searchOrders(vAna, "' OR '1'='1", nowMs);
  const injAfter = sec.searchOrders(sAna, "' OR '1'='1", nowMs);
  const ordAfter = sec.searchOrders(sAna, 'ORD-1001', nowMs);

  // LAB-03: Hardcoded secret, weak hash, admin mint without MFA
  const mintBefore = vuln.mintSharesAdmin(vAdm, { investorId: 'inv-ana', amount: 50000 }, nowMs);
  const mintAfterNoMfa = sec.mintSharesAdmin(sAdm, { investorId: 'inv-ana', amount: 50000 }, nowMs);
  const validTotp = sessionCode(adminMfaSecret, 'adm-aurora', currentWindow(new Date(nowMs)));
  const mintAfterWithMfa = sec.mintSharesAdmin(sAdm, { investorId: 'inv-ana', amount: 100, mfaCode: validTotp }, nowMs);
  const vExp = vuln.exposedSecretsSnapshot();
  const sExp = sec.exposedSecretsSnapshot();

  // LAB-04: Expired & revoked token
  vuln.logout(vAna);
  sec.logout(sAna);
  const expiredOrRevokedBefore = vuln.getWallet(vAna, 'inv-ana', nowMs + 600_000);
  const expiredOrRevokedAfter = sec.getWallet(sAna, 'inv-ana', nowMs + 600_000);
  const sAna2 = sec.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '198.51.100.3', nowMs }).data!.token;
  const freshAfter = sec.getWallet(sAna2, 'inv-ana', nowMs + 1000);

  // LAB-05: Brute force rate limiting
  const bfBefore = Array.from({ length: 7 }, () =>
    vuln.login({ email: 'ana@aurora-investimentos.example', password: 'errada', ip: '203.0.113.50', nowMs }),
  );
  const bfAfter = Array.from({ length: 7 }, () =>
    sec.login({ email: 'ana@aurora-investimentos.example', password: 'errada', ip: '203.0.113.50', nowMs }),
  );
  const bfOtherIp = sec.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '203.0.113.51', nowMs });

  // LAB-06: Sensitive data in logs + integrity chain
  vuln.login({ email: 'ana@aurora-investimentos.example', password: 'SegredoSuperExposto', ip: '198.51.100.9', nowMs });
  sec.login({ email: 'ana@aurora-investimentos.example', password: 'SegredoSuperExposto', ip: '198.51.100.9', nowMs });
  const vulnLogsTxt = JSON.stringify(vuln.readLogs());
  const secLogsTxt = JSON.stringify(sec.readLogs());

  const byId = {
    'LAB-01': {
      antesVulneravel: {
        explorado: idorBefore.ok && idorBefore.status === 200,
        resumo: `HTTP ${idorBefore.status}: investidor Ana alterou a carteira de Bruno para 0x9999…9999 sem bloqueio.`,
      },
      depoisCorrigido: {
        bloqueado: !idorAfter.ok && idorAfter.status === 403,
        usoLegitimoPreservado: ownAfter.ok && ownAfter.status === 200,
        resumo: `HTTP ${idorAfter.status} (${idorAfter.error}); consulta própria de Ana manteve HTTP ${ownAfter.status}.`,
      },
    },
    'LAB-02': {
      antesVulneravel: {
        explorado: injBefore.ok && (injBefore.data?.orders.length ?? 0) > 1,
        resumo: `HTTP ${injBefore.status}: payload "' OR '1'='1" retornou ${injBefore.data?.orders.length ?? 0} ordens incluindo terceiros.`,
      },
      depoisCorrigido: {
        bloqueado: !injAfter.ok && injAfter.status === 400,
        usoLegitimoPreservado: ordAfter.ok && (ordAfter.data?.orders.length ?? 0) === 1,
        resumo: `HTTP ${injAfter.status} (${injAfter.error}); busca válida "ORD-1001" retornou 1 ordem própria.`,
      },
    },
    'LAB-03': {
      antesVulneravel: {
        explorado: mintBefore.ok && vExp.hardcodedSecretPresent && vExp.weakPasswordHashUsed,
        resumo: `HTTP ${mintBefore.status}: emissão de 50.000 cotas sem MFA; segredo hardcoded e hash SHA-256 sem salt.`,
      },
      depoisCorrigido: {
        bloqueado: !mintAfterNoMfa.ok && mintAfterNoMfa.status === 403 && !sExp.hardcodedSecretPresent && !sExp.weakPasswordHashUsed,
        usoLegitimoPreservado: mintAfterWithMfa.ok && mintAfterWithMfa.status === 200,
        resumo: `HTTP ${mintAfterNoMfa.status} sem TOTP; HTTP ${mintAfterWithMfa.status} com MFA válido; scrypt+salt e segredo externo.`,
      },
    },
    'LAB-04': {
      antesVulneravel: {
        explorado: expiredOrRevokedBefore.ok && expiredOrRevokedBefore.status === 200,
        resumo: `HTTP ${expiredOrRevokedBefore.status}: token após logout e +10 min de expiração continuou aceito.`,
      },
      depoisCorrigido: {
        bloqueado: !expiredOrRevokedAfter.ok && expiredOrRevokedAfter.status === 401,
        usoLegitimoPreservado: freshAfter.ok && freshAfter.status === 200,
        resumo: `HTTP ${expiredOrRevokedAfter.status} (${expiredOrRevokedAfter.error}); sessão ativa manteve HTTP ${freshAfter.status}.`,
      },
    },
    'LAB-05': {
      antesVulneravel: {
        explorado: bfBefore.every((r) => r.status === 401),
        resumo: `7/7 tentativas seguidas aceitas sem bloqueio (nenhum 429 retornado).`,
      },
      depoisCorrigido: {
        bloqueado: bfAfter.some((r) => r.status === 429 && Boolean(r.headers?.['Retry-After'])),
        usoLegitimoPreservado: bfOtherIp.ok && bfOtherIp.status === 200,
        resumo: `6ª e 7ª tentativas bloqueadas com HTTP 429 + Retry-After; outro IP legítimo manteve HTTP ${bfOtherIp.status}.`,
      },
    },
    'LAB-06': {
      antesVulneravel: {
        explorado: vulnLogsTxt.includes('SegredoSuperExposto') && vulnLogsTxt.includes('123.456.789-09') && !vuln.verifyLogIntegrity(),
        resumo: `Senha bruta e CPF expostos no log sem máscara e sem cadeia SHA-256 (integridade=false).`,
      },
      depoisCorrigido: {
        bloqueado:
          !secLogsTxt.includes('SegredoSuperExposto') &&
          !secLogsTxt.includes('123.456.789-09') &&
          sec.verifyLogIntegrity(),
        usoLegitimoPreservado: sec.readLogs().length > 0,
        resumo: `Segredos redatados, CPF mascarado via maskPii e cadeia SHA-256 íntegra (integridade=true).`,
      },
    },
  } satisfies Record<string, Omit<LabScenarioResult, 'spec'>>;

  return [...LAB_FINDINGS]
    .sort((a, b) => b.cvss - a.cvss)
    .map((spec) => ({
      spec,
      ...byId[spec.id],
    }));
}

/** Runs a single finding scenario in either 'vulnerable' or 'hardened' mode with live OWASP logs. */
export function runSingleLabScenario(
  id: LabFindingSpec['id'],
  modo: 'vulnerable' | 'hardened',
  nowMs = NOW_MS,
): LabSingleExecutionResult {
  const spec = LAB_FINDINGS.find((f) => f.id === id);
  if (!spec) throw new Error(`Cenário desconhecido: ${id}`);

  const bridgeSecret = randomBytes(32);
  const adminMfaSecret = randomBytes(32);
  const app = modo === 'vulnerable' ? createVulnerableBridge() : createHardenedBridge({ bridgeSecret, adminMfaSecret });

  const anaToken = app.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '198.51.100.1', nowMs }).data!.token;
  const admToken = app.login({ email: 'admin@aurora-investimentos.example', password: 'AdminBridge!2026', ip: '198.51.100.2', nowMs }).data!.token;

  switch (id) {
    case 'LAB-01': {
      const atk = app.updateWallet(anaToken, 'inv-bruno', '0x9999999999999999999999999999999999999999', nowMs);
      const legit = app.getWallet(anaToken, 'inv-ana', nowMs);
      const explorado = atk.ok && atk.status === 200;
      const bloqueado = !atk.ok && atk.status === 403;
      return {
        id,
        spec,
        modo,
        httpStatus: atk.status,
        explorado,
        bloqueado,
        usoLegitimoPreservado: legit.ok && legit.status === 200,
        payloadEnviado: 'POST /bridge/wallets/inv-bruno { wallet: "0x9999…9999" } (sessão de inv-ana)',
        resumo: explorado
          ? `HTTP ${atk.status}: investidor Ana alterou a carteira de Bruno para 0x9999…9999 sem bloqueio.`
          : `HTTP ${atk.status} (${atk.error}); consulta própria de Ana manteve HTTP ${legit.status}.`,
        logs: app.readLogs(),
        integridadeCadeia: app.verifyLogIntegrity(),
      };
    }
    case 'LAB-02': {
      const atk = app.searchOrders(anaToken, "' OR '1'='1", nowMs);
      const legit = app.searchOrders(anaToken, 'ORD-1001', nowMs);
      const explorado = atk.ok && (atk.data?.orders.length ?? 0) > 1;
      const bloqueado = !atk.ok && atk.status === 400;
      return {
        id,
        spec,
        modo,
        httpStatus: atk.status,
        explorado,
        bloqueado,
        usoLegitimoPreservado: legit.ok && (legit.data?.orders.length ?? 0) === 1,
        payloadEnviado: 'GET /bridge/orders?q=' + encodeURIComponent("' OR '1'='1"),
        resumo: explorado
          ? `HTTP ${atk.status}: payload "' OR '1'='1" retornou ${atk.data?.orders.length ?? 0} ordens incluindo terceiros.`
          : `HTTP ${atk.status} (${atk.error}); busca válida "ORD-1001" retornou 1 ordem própria.`,
        logs: app.readLogs(),
        integridadeCadeia: app.verifyLogIntegrity(),
      };
    }
    case 'LAB-03': {
      const atk = app.mintSharesAdmin(admToken, { investorId: 'inv-ana', amount: 50000 }, nowMs);
      const validTotp = sessionCode(adminMfaSecret, 'adm-aurora', currentWindow(new Date(nowMs)));
      const legit =
        modo === 'vulnerable'
          ? atk
          : app.mintSharesAdmin(admToken, { investorId: 'inv-ana', amount: 100, mfaCode: validTotp }, nowMs);
      const exp = app.exposedSecretsSnapshot();
      const explorado = atk.ok && exp.hardcodedSecretPresent && exp.weakPasswordHashUsed;
      const bloqueado = !atk.ok && atk.status === 403 && !exp.hardcodedSecretPresent && !exp.weakPasswordHashUsed;
      return {
        id,
        spec,
        modo,
        httpStatus: atk.status,
        explorado,
        bloqueado,
        usoLegitimoPreservado: legit.ok && legit.status === 200,
        payloadEnviado: 'POST /bridge/admin/mint { investorId: "inv-ana", amount: 50000 } (sem código MFA TOTP)',
        resumo: explorado
          ? `HTTP ${atk.status}: emissão de 50.000 cotas sem MFA; segredo hardcoded e hash SHA-256 sem salt.`
          : `HTTP ${atk.status} (${atk.error}); com MFA válido manteve HTTP ${legit.status}, scrypt+salt e segredo externo.`,
        logs: app.readLogs(),
        integridadeCadeia: app.verifyLogIntegrity(),
      };
    }
    case 'LAB-04': {
      app.logout(anaToken);
      const atk = app.getWallet(anaToken, 'inv-ana', nowMs + 600_000);
      const fresh = app.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '198.51.100.3', nowMs }).data!.token;
      const legit = app.getWallet(fresh, 'inv-ana', nowMs + 1000);
      const explorado = atk.ok && atk.status === 200;
      const bloqueado = !atk.ok && atk.status === 401;
      return {
        id,
        spec,
        modo,
        httpStatus: atk.status,
        explorado,
        bloqueado,
        usoLegitimoPreservado: legit.ok && legit.status === 200,
        payloadEnviado: 'GET /bridge/wallets/inv-ana (token após logout e +10 min de expiração)',
        resumo: explorado
          ? `HTTP ${atk.status}: token após logout e +10 min de expiração continuou aceito.`
          : `HTTP ${atk.status} (${atk.error}); sessão ativa manteve HTTP ${legit.status}.`,
        logs: app.readLogs(),
        integridadeCadeia: app.verifyLogIntegrity(),
      };
    }
    case 'LAB-05': {
      const attempts = Array.from({ length: 7 }, () =>
        app.login({ email: 'ana@aurora-investimentos.example', password: 'errada', ip: '203.0.113.50', nowMs }),
      );
      const otherIp = app.login({ email: 'ana@aurora-investimentos.example', password: 'SenhaAna!2026', ip: '203.0.113.51', nowMs });
      const last = attempts[attempts.length - 1]!;
      const bloqueado = attempts.some((r) => r.status === 429 && Boolean(r.headers?.['Retry-After']));
      const explorado = attempts.every((r) => r.status === 401);
      return {
        id,
        spec,
        modo,
        httpStatus: last.status,
        explorado,
        bloqueado,
        usoLegitimoPreservado: otherIp.ok && otherIp.status === 200,
        payloadEnviado: '7× POST /bridge/login consecutivos do IP 203.0.113.50 com senha incorreta',
        resumo: explorado
          ? '7/7 tentativas seguidas aceitas sem bloqueio (nenhum HTTP 429 retornado).'
          : `6ª e 7ª tentativas bloqueadas com HTTP ${last.status} + Retry-After; outro IP legítimo manteve HTTP ${otherIp.status}.`,
        logs: app.readLogs(),
        integridadeCadeia: app.verifyLogIntegrity(),
      };
    }
    case 'LAB-06': {
      app.login({ email: 'ana@aurora-investimentos.example', password: 'SegredoSuperExposto', ip: '198.51.100.9', nowMs });
      const logs = app.readLogs();
      const txt = JSON.stringify(logs);
      const intact = app.verifyLogIntegrity();
      const explorado = txt.includes('SegredoSuperExposto') && txt.includes('123.456.789-09') && !intact;
      const bloqueado = !txt.includes('SegredoSuperExposto') && !txt.includes('123.456.789-09') && intact;
      return {
        id,
        spec,
        modo,
        httpStatus: 200,
        explorado,
        bloqueado,
        usoLegitimoPreservado: logs.length > 0,
        payloadEnviado: 'POST /bridge/login { email: "ana@…", password: "SegredoSuperExposto" }',
        resumo: explorado
          ? 'Senha bruta e CPF expostos no log sem máscara e sem cadeia SHA-256 (integridade=false).'
          : 'Segredos redatados ([REDACTED]), CPF mascarado via maskPii e cadeia SHA-256 íntegra (integridade=true).',
        logs,
        integridadeCadeia: intact,
      };
    }
  }
}

/** Runs the complete before/after security regression suite and returns a structured LabReport. */
export function runSecurityLabSuite(nowMs = NOW_MS): LabReport {
  const cenarios = runAllScenarios(nowMs);
  const exploradasAntes = cenarios.filter((c) => c.antesVulneravel.explorado).length;
  const corrigidasDepois = cenarios.filter((c) => c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado).length;
  return {
    geradoEm: new Date(nowMs).toISOString(),
    alvo: 'Aurora Ledger Bridge (cópia local isolada em memória · dados 100% sintéticos)',
    totalFalhas: cenarios.length,
    exploradasAntes,
    corrigidasDepois,
    regressaoAprovada: exploradasAntes === cenarios.length && corrigidasDepois === cenarios.length,
    cenarios,
  };
}

export function renderLabMarkdown(report: LabReport): string {
  const lines: string[] = [
    '# Relatório de Segurança — InfoScam Security Lab',
    '',
    '<!-- Gerado por `pnpm gen-lab` a partir de packages/security-lab. Não edite à mão. -->',
    '',
    `> **Alvo isolado:** ${report.alvo}`,
    `> **Referência:** \`${report.geradoEm}\` · **Falhas reproduzidas antes:** ${report.exploradasAntes}/${report.totalFalhas} · **Corrigidas e validadas depois:** ${report.corrigidasDepois}/${report.totalFalhas}`,
    '',
    'Este laboratório executa em memória uma cópia isolada do serviço convencional off-chain (**Aurora Ledger Bridge**) em duas variantes — **v0-vulnerável** e **v1-corrigida (`hardened`)** — demonstrando reprodução, impacto, causa raiz, correção aplicada e validação automatizada de regressão segundo CWE e OWASP ASVS 5.0.',
    '',
    '## Matriz de Ameaças e Sumário Antes / Depois',
    '',
    '| ID | Vulnerabilidade | CVSS | CWE | OWASP ASVS 5.0 | Severidade | Antes (Vulnerável) | Depois (Corrigida) |',
    '|----|-----------------|------|-----|----------------|------------|--------------------|--------------------|',
  ];
  for (const c of report.cenarios) {
    lines.push(
      `| ${c.spec.id} | ${c.spec.titulo} | ${c.spec.cvss.toFixed(1)} | ${c.spec.cwe} | ${c.spec.asvs} | ${c.spec.severidade} | ${c.antesVulneravel.explorado ? 'EXPLORADA' : 'FALHOU'} | ${c.depoisCorrigido.bloqueado && c.depoisCorrigido.usoLegitimoPreservado ? 'BLOQUEADA + REGRESSÃO OK' : 'FALHOU'} |`,
    );
  }
  lines.push('', '## Detalhamento Técnico e Evidências de Regressão');
  for (const c of report.cenarios) {
    lines.push(
      '',
      `### ${c.spec.id} — ${c.spec.titulo}`,
      `- **Classificação:** CVSS **${c.spec.cvss.toFixed(1)}** · ${c.spec.cwe} · ${c.spec.asvs} · Severidade **${c.spec.severidade}**`,
      `- **Componente:** ${c.spec.componente}`,
      `- **Causa raiz:** ${c.spec.causaRaiz}`,
      `- **Impacto:** ${c.spec.impacto}`,
      `- **Evidência antes (vulnerável):** ${c.antesVulneravel.resumo}`,
      `- **Remediação aplicada:** ${c.spec.remediacao}`,
      `- **Evidência depois (corrigida):** ${c.depoisCorrigido.resumo}`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
