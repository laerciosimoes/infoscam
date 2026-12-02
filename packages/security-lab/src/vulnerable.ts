import { createHash, createHmac } from 'node:crypto';
import type { BridgeLogEntry, BridgeOrder, BridgeResponse, LabSessionToken, LedgerBridgeApp } from './types';

// Deliberadamente vulnerável (LAB-03): segredo chumbado no código-fonte de treino.
const HARDCODED_BRIDGE_SECRET = 'aurora-bridge-insecure-secret-2026';

function weakSha256(pw: string): string {
  return createHash('sha256').update(pw).digest('hex');
}

function signToken(userId: string, role: 'investor' | 'admin', jti: string, issuedAtMs: number, expiresAtMs: number): string {
  return createHmac('sha256', HARDCODED_BRIDGE_SECRET)
    .update(`${jti}:${userId}:${role}:${issuedAtMs}:${expiresAtMs}`)
    .digest('hex');
}

/**
 * Isolated intentionally-vulnerable training application ("Aurora Ledger Bridge v0-vulnerável").
 * Models the off-chain API that authenticates users and authorizes blockchain share minting.
 * Never exposed to the internet; used exclusively in memory for before/after verification.
 */
export function createVulnerableBridge(): LedgerBridgeApp {
  const users = new Map<
    string,
    { userId: string; email: string; role: 'investor' | 'admin'; passwordHash: string; wallet: string; cpf: string }
  >([
    [
      'ana@aurora-investimentos.example',
      {
        userId: 'inv-ana',
        email: 'ana@aurora-investimentos.example',
        role: 'investor',
        passwordHash: weakSha256('SenhaAna!2026'),
        wallet: '0x1111111111111111111111111111111111111111',
        cpf: '123.456.789-09',
      },
    ],
    [
      'bruno@aurora-investimentos.example',
      {
        userId: 'inv-bruno',
        email: 'bruno@aurora-investimentos.example',
        role: 'investor',
        passwordHash: weakSha256('SenhaBruno!2026'),
        wallet: '0x2222222222222222222222222222222222222222',
        cpf: '987.654.321-00',
      },
    ],
    [
      'admin@aurora-investimentos.example',
      {
        userId: 'adm-aurora',
        email: 'admin@aurora-investimentos.example',
        role: 'admin',
        passwordHash: weakSha256('AdminBridge!2026'),
        wallet: '0xe4b5a0590002bc1c9d0e5f4fd98749ffd51d5451',
        cpf: '111.222.333-44',
      },
    ],
  ]);

  const byId = new Map([...users.values()].map((u) => [u.userId, u]));
  const orders: BridgeOrder[] = [
    { orderId: 'ORD-1001', investorId: 'inv-ana', asset: 'AURX', amount: 150, status: 'settled' },
    { orderId: 'ORD-1002', investorId: 'inv-bruno', asset: 'AURX', amount: 900, status: 'settled' },
    { orderId: 'ORD-1003', investorId: 'inv-bruno', asset: 'USDC', amount: 5000, status: 'pending' },
  ];
  const logs: BridgeLogEntry[] = [];
  let seq = 0;

  const verifyWeakToken = (t: LabSessionToken): boolean => {
    // LAB-04: ignora expiresAtMs e ignora lista de revogação.
    return t.sig === signToken(t.userId, t.role, t.jti, t.issuedAtMs, t.expiresAtMs);
  };

  return {
    mode: 'vulnerable',

    login({ email, password, nowMs }) {
      // LAB-05: sem rate limiting; LAB-06: grava senha e CPF brutos no log.
      const u = users.get(email.toLowerCase());
      if (!u || u.passwordHash !== weakSha256(password)) {
        logs.push({
          ts: new Date(nowMs).toISOString(),
          action: 'login_failed',
          detail: `email=${email} password=${password}`,
        });
        return { status: 401, ok: false, error: 'credenciais inválidas' };
      }
      const jti = `jti-vuln-${++seq}`;
      const token: LabSessionToken = {
        jti,
        userId: u.userId,
        role: u.role,
        issuedAtMs: nowMs,
        expiresAtMs: nowMs + 300_000,
        sig: signToken(u.userId, u.role, jti, nowMs, nowMs + 300_000),
      };
      logs.push({
        ts: new Date(nowMs).toISOString(),
        action: 'login_ok',
        detail: `user=${u.userId} cpf=${u.cpf} token=${token.sig}`,
      });
      return { status: 200, ok: true, data: { token, userId: u.userId } };
    },

    logout() {
      // LAB-04: não invalida o token no servidor.
      return { status: 200, ok: true, data: { revoked: false } };
    },

    getWallet(token, investorId) {
      if (!verifyWeakToken(token)) return { status: 401, ok: false, error: 'não autenticado' };
      // LAB-01: BOLA/IDOR — aceita qualquer investorId sem checar token.userId.
      const u = byId.get(investorId);
      if (!u) return { status: 404, ok: false, error: 'investidor não encontrado' };
      return { status: 200, ok: true, data: { investorId: u.userId, wallet: u.wallet, cpfMasked: u.cpf } };
    },

    updateWallet(token, investorId, newWallet) {
      if (!verifyWeakToken(token)) return { status: 401, ok: false, error: 'não autenticado' };
      // LAB-01: permite sobrescrever carteira de outro investidor!
      const u = byId.get(investorId);
      if (!u) return { status: 404, ok: false, error: 'investidor não encontrado' };
      u.wallet = newWallet;
      return { status: 200, ok: true, data: { investorId: u.userId, wallet: u.wallet } };
    },

    searchOrders(token, query) {
      if (!verifyWeakToken(token)) return { status: 401, ok: false, error: 'não autenticado' };
      // LAB-02: predicado inseguro vulnerável a bypass booleano (' OR '1'='1).
      if (/'\s*or\s*'1'\s*=\s*'1/i.test(query)) {
        return { status: 200, ok: true, data: { orders: [...orders] } };
      }
      const matched = orders.filter((o) => o.investorId === token.userId && o.orderId.includes(query));
      return { status: 200, ok: true, data: { orders: matched } };
    },

    mintSharesAdmin(token, { investorId, amount }, nowMs) {
      if (!verifyWeakToken(token)) return { status: 401, ok: false, error: 'não autenticado' };
      if (token.role !== 'admin') return { status: 403, ok: false, error: 'apenas admin' };
      // LAB-03: sem verificação de MFA (TOTP) em operação crítica on-chain.
      const txRef = `0xvuln${String(++seq).padStart(8, '0')}`;
      orders.push({ orderId: `ORD-${1000 + seq}`, investorId, asset: 'AURX', amount, status: 'settled' });
      logs.push({ ts: new Date(nowMs).toISOString(), action: 'admin_mint', detail: `investor=${investorId} amount=${amount}` });
      return { status: 200, ok: true, data: { txRef, minted: amount } };
    },

    readLogs() {
      return logs;
    },

    verifyLogIntegrity() {
      // LAB-06: sem cadeia criptográfica — retorna falso para indicar ausência de prova de integridade.
      return false;
    },

    exposedSecretsSnapshot() {
      return { hardcodedSecretPresent: true, weakPasswordHashUsed: true };
    },
  };
}
