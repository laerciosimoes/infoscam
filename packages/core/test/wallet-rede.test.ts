import { encodeFunctionData, maxUint256, parseAbi, type Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import { assessTransactionLive, MOTIVO_REDE_RECUSA } from '../src/wallet/assess-live';
import type { TxInput } from '../src/wallet/decode';
import { loadLiveWorld, PERMIT2, type ChainReader } from '../src/wallet/live-world';
import { MSG_REDE_SEM_CARTEIRA, parseTxRequest } from '../src/wallet/request';
import { loadSigned, NOW } from './helpers';

const W = '0x28c6c06298d514db089934071355e5743bf21d60';
const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const NFT = '0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d';
const SPENDER = '0x1234567890abcdef1234567890abcdef12345678';
const EOA = '0x9999999999999999999999999999999999999999';

const abi = parseAbi([
  'function approve(address spender, uint256 amount)',
  'function transfer(address to, uint256 amount)',
  'function setApprovalForAll(address operator, bool approved)',
]);

interface FakeState {
  usdcBalance: bigint;
  usdcAllowance: bigint;
  nftHeld: bigint;
  ownerOf: Record<string, string>;
  operator: boolean;
  callFails?: string;
  down?: boolean;
}

function fakeReader(st: FakeState, log: string[] = []): ChainReader {
  return {
    async blockNumber() {
      if (st.down) throw new Error('rpc down');
      return 123n;
    },
    async balance() {
      return 2n * 10n ** 18n;
    },
    async code(a) {
      return a === USDC || a === NFT ? '0x6080' : '0x';
    },
    async read(a, _abi, fn, args) {
      log.push(`${a}.${fn}`);
      if (a === USDC) {
        if (fn === 'decimals') return 6;
        if (fn === 'symbol') return 'USDC';
        if (fn === 'name') return 'USD Coin';
        if (fn === 'balanceOf') return st.usdcBalance;
        if (fn === 'allowance') return st.usdcAllowance;
        if (fn === 'supportsInterface') return false;
      }
      if (a === NFT) {
        if (fn === 'supportsInterface') return args[0] === '0x80ac58cd';
        if (fn === 'name') return 'Coleção Real';
        if (fn === 'symbol') return 'REAL';
        if (fn === 'balanceOf') return st.nftHeld;
        if (fn === 'ownerOf') return st.ownerOf[String(args[0])] ?? EOA;
        if (fn === 'isApprovedForAll') return st.operator;
      }
      throw new Error('execution reverted');
    },
    async call() {
      return st.callFails ? { ok: false, motivo: st.callFails } : { ok: true };
    },
  };
}

const call = (para: string, data: Hex): TxInput => ({ modo: 'chamada', rede: 'ethereum', para, data, valor: 0n });
const base: FakeState = { usdcBalance: 500_000_000n, usdcAllowance: 0n, nftHeld: 30n, ownerOf: { '7': W }, operator: false };

async function run(input: TxInput, st: Partial<FakeState> = {}) {
  return assessTransactionLive(input, 'ethereum', W, loadSigned(), NOW, { reader: fakeReader({ ...base, ...st }) });
}

describe('SafeSign na rede real', () => {
  it('lê o token e o saldo reais e aponta a aprovação ilimitada', async () => {
    const r = await run(call(USDC, encodeFunctionData({ abi, functionName: 'approve', args: [SPENDER, maxUint256] })));
    expect(r.fonte).toBe('rede');
    expect(r.bloco).toBe('123');
    expect(r.rede).toBe('ethereum');
    expect(r.risco).toBe('perigo');
    expect(r.contrato?.nome).toBe('USD Coin');
    const row = r.efeitos.find((e) => e.tipo === 'permissao');
    expect(row?.ativo).toContain('USDC');
    expect(row?.antes).toBe('nenhuma');
    expect(r.execucao).toEqual({ recusada: false });
    expect(r.lina).toContain('Nenhuma empresa séria pede isso');
    expect(r.lina).not.toContain('Aurora');
  });

  it('usa a permissão que já existe na rede como "antes"', async () => {
    const r = await run(call(USDC, encodeFunctionData({ abi, functionName: 'approve', args: [SPENDER, 0n] })), { usdcAllowance: 200_000_000n });
    const row = r.efeitos.find((e) => e.tipo === 'permissao');
    expect(row?.antes).toContain('200');
    expect(row?.depois).toBe('nenhuma');
  });

  it('envio maior que o saldo real falharia, e o eth_call recusado vira motivo', async () => {
    const r = await run(call(USDC, encodeFunctionData({ abi, functionName: 'transfer', args: [SPENDER, 1_000_000_000n] })), {
      callFails: 'ERC20: transfer amount exceeds balance',
    });
    expect(r.falharia).toBe(true);
    expect(r.execucao).toEqual({ recusada: true, motivo: 'ERC20: transfer amount exceeds balance' });
    expect(r.motivos.some((m) => m.startsWith(MOTIVO_REDE_RECUSA))).toBe(true);
  });

  it('reconhece NFT pela interface ERC-165 e conta os itens reais no operador', async () => {
    const r = await run(call(NFT, encodeFunctionData({ abi, functionName: 'setApprovalForAll', args: [SPENDER, true] })));
    expect(r.risco).toBe('perigo');
    const row = r.efeitos.find((e) => e.tipo === 'operador');
    expect(row?.antes).toBe('sem acesso');
    expect(row?.depois).toContain('30 itens');
    expect(r.lina).toContain('TODOS');
  });

  it('approve numa coleção ERC-721 vira permissão sobre o item (não ERC-20)', async () => {
    const r = await run(call(NFT, encodeFunctionData({ abi, functionName: 'approve', args: [SPENDER, 7n] })));
    expect(r.kind).toBe('aprovacao_nft');
    expect(r.falharia).toBe(false);
  });

  it('lê a permissão do Permit2 da própria rede', async () => {
    const log: string[] = [];
    const input: TxInput = {
      modo: 'chamada',
      rede: 'ethereum',
      para: PERMIT2,
      data: encodeFunctionData({
        abi: parseAbi(['function approve(address token, address spender, uint160 amount, uint48 expiration)']),
        functionName: 'approve',
        args: [USDC, SPENDER, 2n ** 160n - 1n, 2 ** 48 - 1],
      }),
      valor: 0n,
    };
    await loadLiveWorld(input, 'ethereum', W, fakeReader(base, log), NOW);
    expect(log).toContain(`${PERMIT2}.allowance`);
  });

  it('falha fechado quando a rede não responde', async () => {
    await expect(run(call(USDC, '0x'), { down: true })).rejects.toThrow();
  });
});

describe('pedido com carteira real', () => {
  it('exige a carteira fora da sepolia e aceita as redes suportadas', () => {
    const body = { rede: 'ethereum', para: USDC, data: '0x' };
    expect(parseTxRequest(JSON.stringify(body))).toEqual({ ok: false, erro: MSG_REDE_SEM_CARTEIRA });
    const ok = parseTxRequest(JSON.stringify({ ...body, carteira: '0x28C6c06298d514Db089934071355E5743bf21d60' }));
    expect(ok.ok && ok.carteira).toBe(W);
    const bad = parseTxRequest(JSON.stringify({ ...body, rede: 'solana', carteira: W }));
    expect(bad.ok).toBe(false);
    const demo = parseTxRequest(JSON.stringify({ rede: 'sepolia', para: USDC, data: '0x' }));
    expect(demo.ok && demo.carteira).toBeNull();
  });
});
