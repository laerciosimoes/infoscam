import { createPublicClient, http, parseAbi, type Chain, type Hex } from 'viem';
import { arbitrum, base, mainnet, polygon, sepolia } from 'viem/chains';
import { decodeTransaction, type Effect, type TxInput } from './decode';
import { lc } from './format';
import { key, type TokenInfo, type World } from './world';

/**
 * Real-chain world for the pre-sign check. Given the user's wallet address, reads from a public
 * RPC everything the simulation needs, at one block: native balance, the touched tokens' kind,
 * symbol and decimals, the wallet's balances, current ERC-20 and Permit2 allowances, NFT ownership
 * and operator approvals. Nothing is signed or sent: only `eth_call`/`eth_getBalance`/`eth_getCode`.
 * The same deterministic simulate()/assess() then run over this world.
 */

export const REDES_REAIS = ['sepolia', 'ethereum', 'base', 'polygon', 'arbitrum'] as const;
export type RedeReal = (typeof REDES_REAIS)[number];

interface RedeConfig {
  chain: Chain;
  rpc: string;
  nome: string;
  nativo: { simbolo: string; nome: string; decimais: number };
}

export const REDES: Record<RedeReal, RedeConfig> = {
  sepolia: { chain: sepolia, rpc: 'https://ethereum-sepolia-rpc.publicnode.com', nome: 'Sepolia (rede de teste)', nativo: { simbolo: 'ETH', nome: 'ETH de teste (Sepolia)', decimais: 18 } },
  ethereum: { chain: mainnet, rpc: 'https://ethereum-rpc.publicnode.com', nome: 'Ethereum', nativo: { simbolo: 'ETH', nome: 'Ether', decimais: 18 } },
  base: { chain: base, rpc: 'https://base-rpc.publicnode.com', nome: 'Base', nativo: { simbolo: 'ETH', nome: 'Ether (Base)', decimais: 18 } },
  polygon: { chain: polygon, rpc: 'https://polygon-bor-rpc.publicnode.com', nome: 'Polygon', nativo: { simbolo: 'POL', nome: 'POL', decimais: 18 } },
  arbitrum: { chain: arbitrum, rpc: 'https://arbitrum-one-rpc.publicnode.com', nome: 'Arbitrum One', nativo: { simbolo: 'ETH', nome: 'Ether (Arbitrum)', decimais: 18 } },
};

/** Permit2 has the same address on every chain. */
export const PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
/** Most contracts a single request may make us inspect (keeps the RPC work bounded). */
export const MAX_CONTRATOS = 6;

const ERC20 = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
]);
const ERC165 = parseAbi(['function supportsInterface(bytes4) view returns (bool)']);
const ERC721 = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function ownerOf(uint256) view returns (address)',
  'function isApprovedForAll(address owner, address operator) view returns (bool)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
]);
const ERC1155 = parseAbi([
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function isApprovedForAll(address account, address operator) view returns (bool)',
]);
const PERMIT2_ABI = parseAbi([
  'function allowance(address owner, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)',
]);

const IFACE_721 = '0x80ac58cd';
const IFACE_1155 = '0xd9b67a26';

type Abi = readonly unknown[];

/** The read-only chain operations the world needs. Injected in tests. */
export interface ChainReader {
  blockNumber(): Promise<bigint>;
  balance(address: string, block: bigint): Promise<bigint>;
  code(address: string, block: bigint): Promise<Hex | undefined>;
  /** Throws when the call reverts or the contract does not have the function. */
  read(address: string, abi: Abi, functionName: string, args: readonly unknown[], block: bigint): Promise<unknown>;
  /** eth_call of the transaction itself, from the wallet. */
  call(tx: { from: string; to: string; data: Hex; value: bigint }, block: bigint): Promise<{ ok: true } | { ok: false; motivo: string }>;
}

export function createRpcReader(rede: RedeReal, rpcUrl?: string, timeoutMs = 4000): ChainReader {
  const cfg = REDES[rede];
  const client = createPublicClient({ chain: cfg.chain, transport: http(rpcUrl ?? cfg.rpc, { timeout: timeoutMs, batch: true, retryCount: 1 }) });
  const addr = (a: string) => a as `0x${string}`;
  return {
    blockNumber: () => client.getBlockNumber(),
    balance: (a, blockNumber) => client.getBalance({ address: addr(a), blockNumber }),
    code: (a, blockNumber) => client.getCode({ address: addr(a), blockNumber }),
    read: (a, abi, functionName, args, blockNumber) =>
      client.readContract({ address: addr(a), abi: abi as never, functionName: functionName as never, args: args as never, blockNumber }),
    async call(tx, blockNumber) {
      try {
        await client.call({ account: addr(tx.from), to: addr(tx.to), data: tx.data, value: tx.value, blockNumber });
        return { ok: true };
      } catch (err) {
        const raw = err instanceof Error ? ((err as { shortMessage?: string }).shortMessage ?? err.message) : String(err);
        return { ok: false, motivo: raw.split('\n')[0]?.slice(0, 160) ?? 'execução revertida' };
      }
    },
  };
}

/** A world with no tokens and an empty wallet: enough to decode and learn which contracts matter. */
function emptyWorld(rede: RedeReal, carteira: string): World {
  const cfg = REDES[rede];
  return {
    rede,
    chainId: cfg.chain.id,
    nativo: { ...cfg.nativo },
    tokens: new Map(),
    carteira: {
      endereco: lc(carteira),
      rotulo: `Sua carteira na rede ${cfg.nome}`,
      nativo: 0n,
      saldos: new Map(),
      nfts: new Map(),
      permissoes: new Map(),
      permit2: new Map(),
      operadores: new Set(),
    },
    fonte: 'rede',
  };
}

function contractsOf(input: TxInput, efeitos: Effect[]): string[] {
  const out = new Set<string>();
  if (input.modo === 'chamada') out.add(lc(input.para));
  else if (typeof input.typedData.domain.verifyingContract === 'string') out.add(lc(input.typedData.domain.verifyingContract));
  for (const e of efeitos) {
    if (e.tipo === 'envio' && e.ativo !== 'nativo') out.add(e.ativo);
    if (e.tipo === 'saque_assinado' || e.tipo === 'permissao' || e.tipo === 'emissao') out.add(e.token);
    if (e.tipo === 'envio_nft' || e.tipo === 'permissao_nft' || e.tipo === 'operador') out.add(e.colecao);
  }
  return [...out].slice(0, MAX_CONTRATOS);
}

async function attempt<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

async function classify(r: ChainReader, a: string, block: bigint): Promise<TokenInfo | null> {
  if (a === PERMIT2) return { endereco: a, tipo: 'permit2', simbolo: 'PERMIT2', nome: 'Permit2 (contrato de permissões)', decimais: 0 };
  const code = await attempt(r.code(a, block));
  if (!code || code === '0x') return null;
  const [is721, is1155] = await Promise.all([
    attempt(r.read(a, ERC165, 'supportsInterface', [IFACE_721], block)),
    attempt(r.read(a, ERC165, 'supportsInterface', [IFACE_1155], block)),
  ]);
  if (is721 === true || is1155 === true) {
    const [nome, simbolo] = await Promise.all([attempt(r.read(a, ERC721, 'name', [], block)), attempt(r.read(a, ERC721, 'symbol', [], block))]);
    const s = typeof simbolo === 'string' && simbolo.trim() ? simbolo.trim().slice(0, 16) : 'NFT';
    const n = typeof nome === 'string' && nome.trim() ? nome.trim().slice(0, 48) : `coleção ${s}`;
    return { endereco: a, tipo: is721 === true ? 'erc721' : 'erc1155', simbolo: s, nome: n, decimais: 0 };
  }
  const [dec, simbolo, nome] = await Promise.all([
    attempt(r.read(a, ERC20, 'decimals', [], block)),
    attempt(r.read(a, ERC20, 'symbol', [], block)),
    attempt(r.read(a, ERC20, 'name', [], block)),
  ]);
  const d = typeof dec === 'number' ? dec : typeof dec === 'bigint' ? Number(dec) : null;
  if (d === null || d < 0 || d > 36 || typeof simbolo !== 'string') return null;
  const s = simbolo.trim().slice(0, 16) || 'TOKEN';
  return { endereco: a, tipo: 'erc20', simbolo: s, nome: typeof nome === 'string' && nome.trim() ? nome.trim().slice(0, 48) : s, decimais: d };
}

export interface LiveWorld {
  world: World;
  /** Result of eth_call of the transaction from the wallet (calls only). */
  execucao: { ok: true } | { ok: false; motivo: string } | null;
}

/**
 * Builds the world for `carteira` on `rede`, reading only what the request touches.
 * Throws when the RPC cannot be reached at all (the route then fails closed).
 */
export async function loadLiveWorld(input: TxInput, rede: RedeReal, carteira: string, r: ChainReader, now: Date): Promise<LiveWorld> {
  const world = emptyWorld(rede, carteira);
  const W = world.carteira.endereco;
  const block = await r.blockNumber();
  world.bloco = block;

  // 1. Which contracts matter, then what each one is.
  const firstPass = decodeTransaction(input, world, now);
  const infos = await Promise.all(contractsOf(input, firstPass.efeitos).map((a) => classify(r, a, block)));
  for (const t of infos) if (t) world.tokens.set(t.endereco, t);

  // 2. Decode again with the real token kinds (approve/transferFrom differ between ERC-20 and ERC-721).
  const decoded = decodeTransaction(input, world, now);
  const w = world.carteira;
  const tasks: Promise<void>[] = [
    r.balance(W, block).then((v) => {
      w.nativo = v;
    }),
  ];
  const big = (v: unknown) => (typeof v === 'bigint' ? v : null);

  for (const t of world.tokens.values()) {
    if (t.tipo === 'erc20') {
      tasks.push(
        attempt(r.read(t.endereco, ERC20, 'balanceOf', [W], block)).then((v) => {
          w.saldos.set(t.endereco, big(v) ?? 0n);
        }),
      );
    } else if (t.tipo === 'erc721') {
      tasks.push(
        attempt(r.read(t.endereco, ERC721, 'balanceOf', [W], block)).then((v) => {
          const n = big(v);
          if (n !== null) (w.nftQuantidade ??= new Map()).set(t.endereco, n);
        }),
      );
    }
  }

  for (const e of decoded.efeitos) {
    if (e.tipo === 'permissao' && e.dono === W) {
      const k = key(e.token, e.gastador);
      if (e.via === 'permit2') {
        tasks.push(
          attempt(r.read(PERMIT2, PERMIT2_ABI, 'allowance', [W, e.token, e.gastador], block)).then((v) => {
            const [valor, expiracao] = Array.isArray(v) ? (v as [bigint, number | bigint]) : [0n, 0];
            if (valor > 0n) w.permit2.set(k, { valor, expiracao: BigInt(expiracao) });
          }),
        );
      } else {
        tasks.push(
          attempt(r.read(e.token, ERC20, 'allowance', [W, e.gastador], block)).then((v) => {
            const n = big(v);
            if (n && n > 0n) w.permissoes.set(k, n);
          }),
        );
      }
    }
    if ((e.tipo === 'envio_nft' || e.tipo === 'permissao_nft') && world.tokens.has(e.colecao)) {
      const t = world.tokens.get(e.colecao);
      const items = w.nfts.get(e.colecao) ?? new Map<bigint, bigint>();
      w.nfts.set(e.colecao, items);
      if (t?.tipo === 'erc1155') {
        tasks.push(
          attempt(r.read(e.colecao, ERC1155, 'balanceOf', [W, e.id], block)).then((v) => {
            const n = big(v);
            if (n && n > 0n) items.set(e.id, n);
          }),
        );
      } else {
        tasks.push(
          attempt(r.read(e.colecao, ERC721, 'ownerOf', [e.id], block)).then((v) => {
            if (typeof v === 'string' && lc(v) === W) items.set(e.id, 1n);
          }),
        );
      }
    }
    if (e.tipo === 'operador') {
      const abi = world.tokens.get(e.colecao)?.tipo === 'erc1155' ? ERC1155 : ERC721;
      tasks.push(
        attempt(r.read(e.colecao, abi, 'isApprovedForAll', [W, e.operador], block)).then((v) => {
          if (v === true) w.operadores.add(key(e.colecao, e.operador));
        }),
      );
    }
  }

  const execucao =
    input.modo === 'chamada' ? r.call({ from: W, to: lc(input.para), data: input.data, value: input.valor }, block) : Promise.resolve(null);
  const [, exec] = await Promise.all([Promise.all(tasks), execucao]);
  return { world, execucao: exec };
}
