import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  chainEvent,
  FixedWindowCounter,
  GENESIS_HASH,
  maskPii,
  retryAfterSeconds,
  verifyChainState,
  verifyLiveCode,
  type SentinelEvent,
} from '@pegafraude/core';
import type { BridgeLogEntry, BridgeOrder, LabSessionToken, LedgerBridgeApp } from './types';

export interface HardenedBridgeOptions {
  /** Required injected session signing key (>= 32 bytes). Fail-closed if missing/short. */
  bridgeSecret: Uint8Array;
  /** Required injected TOTP secret for admin MFA (>= 32 bytes). */
  adminMfaSecret: Uint8Array;
}

const querySchema = z.string().trim().max(40).regex(/^[A-Za-z0-9-]*$/, 'consulta inválida');
const walletSchema = z.string().trim().regex(/^0x[0-9a-fA-F]{40}$/, 'endereço EVM inválido');

function hashPasswordScrypt(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function signToken(
  secret: Uint8Array,
  userId: string,
  role: 'investor' | 'admin',
  jti: string,
  issuedAtMs: number,
  expiresAtMs: number,
): string {
  return createHmac('sha256', secret)
    .update(`is-bridge:v1:${jti}:${userId}:${role}:${issuedAtMs}:${expiresAtMs}`)
    .digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/**
 * Hardened version of "Aurora Ledger Bridge (v1-corrigida)".
 * Fixes LAB-01 through LAB-06 with fail-closed session verification, RBAC/ownership,
 * parameterized Zod validation, scrypt password hashing, admin TOTP MFA, rate limiting
 * and hash-chained PII-redacted logs.
 */
export function createHardenedBridge(opts: HardenedBridgeOptions): LedgerBridgeApp {
  if (!(opts.bridgeSecret instanceof Uint8Array) || opts.bridgeSecret.length < 32) {
    throw new Error('bridgeSecret obrigatório (>= 32 bytes)');
  }
  if (!(opts.adminMfaSecret instanceof Uint8Array) || opts.adminMfaSecret.length < 32) {
    throw new Error('adminMfaSecret obrigatório (>= 32 bytes)');
  }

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
        passwordHash: hashPasswordScrypt('SenhaAna!2026'),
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
        passwordHash: hashPasswordScrypt('SenhaBruno!2026'),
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
        passwordHash: hashPasswordScrypt('AdminBridge!2026'),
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

  const revokedJtis = new Set<string>();
  const limiter = new FixedWindowCounter();
  const chain: SentinelEvent[] = [];
  let lastHash = GENESIS_HASH;
  let seq = 0;

  const appendLog = (action: string, rawDetail: string, nowMs: number, ip = 'local') => {
    const safe = maskPii(rawDetail.replace(/(password|token|sig)=[^\s]+/gi, '$1=[REDACTED]'));
    const ev = chainEvent(lastHash, {
      ts: new Date(nowMs).toISOString(),
      tipo: action === 'rbac_denied' ? 'acesso_nao_autorizado' : 'limite_excedido',
      rota: `/bridge/${action}`,
      ipHash: createHmac('sha256', opts.bridgeSecret).update(ip).digest('hex').slice(0, 16),
      detalhe: safe,
    });
    lastHash = ev.hash;
    chain.push(ev);
  };

  const verifyStrictToken = (t: LabSessionToken, nowMs: number): boolean => {
    if (!t || revokedJtis.has(t.jti)) return false;
    if (nowMs >= t.expiresAtMs || nowMs < t.issuedAtMs) return false;
    const expected = signToken(opts.bridgeSecret, t.userId, t.role, t.jti, t.issuedAtMs, t.expiresAtMs);
    return constantTimeHexEqual(t.sig, expected);
  };

  return {
    mode: 'hardened',

    login({ email, password, ip, nowMs }) {
      const normalizedEmail = email.trim().toLowerCase();
      const dec = limiter.hit(`login:${ip}:${normalizedEmail}`, 5, 60_000, nowMs);
      if (!dec.success) {
        const retry = String(retryAfterSeconds(dec.reset, nowMs));
        appendLog('rate_limit', `bloqueio força bruta`, nowMs, ip);
        return {
          status: 429,
          ok: false,
          error: 'muitas tentativas de login; tente novamente em instantes',
          headers: { 'Retry-After': retry },
        };
      }
      const u = users.get(normalizedEmail);
      if (!u || !verifyPasswordScrypt(password, u.passwordHash)) {
        appendLog('login_failed', `falha de autenticação para ${normalizedEmail}`, nowMs, ip);
        return { status: 401, ok: false, error: 'credenciais inválidas' };
      }
      const jti = `jti-sec-${++seq}-${randomBytes(4).toString('hex')}`;
      const issuedAtMs = nowMs;
      const expiresAtMs = nowMs + 300_000;
      const token: LabSessionToken = {
        jti,
        userId: u.userId,
        role: u.role,
        issuedAtMs,
        expiresAtMs,
        sig: signToken(opts.bridgeSecret, u.userId, u.role, jti, issuedAtMs, expiresAtMs),
      };
      appendLog('login_ok', `sessão emitida para user=${u.userId} cpf=${u.cpf}`, nowMs, ip);
      return { status: 200, ok: true, data: { token, userId: u.userId } };
    },

    logout(token) {
      revokedJtis.add(token.jti);
      return { status: 200, ok: true, data: { revoked: true } };
    },

    getWallet(token, investorId, nowMs) {
      if (!verifyStrictToken(token, nowMs)) return { status: 401, ok: false, error: 'sessão inválida ou expirada' };
      if (token.role !== 'admin' && token.userId !== investorId) {
        appendLog('rbac_denied', `acesso negado em carteira de ${investorId}`, nowMs);
        return { status: 403, ok: false, error: 'acesso negado ao recurso de outro titular' };
      }
      const u = byId.get(investorId);
      if (!u) return { status: 404, ok: false, error: 'investidor não encontrado' };
      return { status: 200, ok: true, data: { investorId: u.userId, wallet: u.wallet, cpfMasked: maskPii(u.cpf) } };
    },

    updateWallet(token, investorId, newWallet, nowMs) {
      if (!verifyStrictToken(token, nowMs)) return { status: 401, ok: false, error: 'sessão inválida ou expirada' };
      if (token.role !== 'admin' && token.userId !== investorId) {
        appendLog('rbac_denied', `alteração negada em carteira de ${investorId}`, nowMs);
        return { status: 403, ok: false, error: 'acesso negado: somente o próprio titular pode alterar a carteira' };
      }
      const parsedWallet = walletSchema.safeParse(newWallet);
      if (!parsedWallet.success) return { status: 400, ok: false, error: parsedWallet.error.issues[0]?.message ?? 'endereço inválido' };
      const u = byId.get(investorId);
      if (!u) return { status: 404, ok: false, error: 'investidor não encontrado' };
      u.wallet = parsedWallet.data.toLowerCase();
      return { status: 200, ok: true, data: { investorId: u.userId, wallet: u.wallet } };
    },

    searchOrders(token, query, nowMs) {
      if (!verifyStrictToken(token, nowMs)) return { status: 401, ok: false, error: 'sessão inválida ou expirada' };
      const parsed = querySchema.safeParse(query);
      if (!parsed.success) {
        return { status: 400, ok: false, error: 'parâmetro de busca inválido' };
      }
      const q = parsed.data;
      const scoped = orders.filter((o) => o.investorId === token.userId && (!q || o.orderId.includes(q)));
      return { status: 200, ok: true, data: { orders: scoped } };
    },

    mintSharesAdmin(token, { investorId, amount, mfaCode }, nowMs) {
      if (!verifyStrictToken(token, nowMs)) return { status: 401, ok: false, error: 'sessão inválida ou expirada' };
      if (token.role !== 'admin') return { status: 403, ok: false, error: 'acesso restrito a administradores' };
      const mfa = verifyLiveCode(
        mfaCode ?? '',
        [{ id: 'adm-aurora', nome: 'Admin Aurora', cargo: 'Operador' }],
        opts.adminMfaSecret,
        new Date(nowMs),
      );
      if (!mfa) {
        appendLog('rbac_denied', `mint bloqueado sem MFA válido para ${investorId}`, nowMs);
        return { status: 403, ok: false, error: 'código MFA (TOTP) obrigatório para operação administrativa' };
      }
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) {
        return { status: 400, ok: false, error: 'quantidade inválida' };
      }
      const txRef = `0xsec${String(++seq).padStart(8, '0')}`;
      orders.push({ orderId: `ORD-${1000 + seq}`, investorId, asset: 'AURX', amount, status: 'settled' });
      appendLog('admin_mint', `emissão autorizada com MFA para ${investorId} qty=${amount}`, nowMs);
      return { status: 200, ok: true, data: { txRef, minted: amount } };
    },

    readLogs(): BridgeLogEntry[] {
      return chain.map((e) => ({
        ts: e.ts,
        action: e.rota.replace('/bridge/', ''),
        detail: e.detalhe,
        prevHash: e.prevHash,
        hash: e.hash,
      }));
    },

    verifyLogIntegrity() {
      return verifyChainState(chain, { lastHash, total: chain.length, maxLen: 500 });
    },

    exposedSecretsSnapshot() {
      return { hardcodedSecretPresent: false, weakPasswordHashUsed: false };
    },
  };
}
