import { parseUnits } from 'viem';
import { checksum, formatAmount, shortAddress, type AmountUnit } from './format';
import tokensFixture from '../../../../fixtures/world/tokens.json';
import walletFixture from '../../../../fixtures/world/wallet.json';

/**
 * Fictional on-chain world for the pre-sign check: a token list (names and decimals only, never
 * "official") and one test wallet with balances, allowances and NFT operator approvals.
 * Everything is deterministic fixture state: no RPC, no chain.
 */

export type TokenKind = 'erc20' | 'erc721' | 'erc1155' | 'permit2';

export interface TokenInfo {
  endereco: string;
  tipo: TokenKind;
  simbolo: string;
  nome: string;
  decimais: number;
}

export interface WalletState {
  endereco: string;
  rotulo: string;
  /** Native balance in wei. */
  nativo: bigint;
  /** token (lowercase) → balance in base units. */
  saldos: Map<string, bigint>;
  /** collection (lowercase) → token ids owned → amount (1 for ERC-721). */
  nfts: Map<string, Map<bigint, bigint>>;
  /** `${token}|${spender}` (lowercase) → ERC-20 allowance in base units. */
  permissoes: Map<string, bigint>;
  /** `${token}|${spender}` (lowercase) → Permit2 allowance and expiration (unix seconds). */
  permit2: Map<string, { valor: bigint; expiracao: bigint }>;
  /** `${collection}|${operator}` (lowercase) with setApprovalForAll = true. */
  operadores: Set<string>;
  /** collection → number of items held, when read from the chain (ids may be only partly known). */
  nftQuantidade?: Map<string, bigint>;
}

export interface World {
  rede: string;
  chainId: number;
  nativo: { simbolo: string; nome: string; decimais: number };
  /** address (lowercase) → token info. */
  tokens: Map<string, TokenInfo>;
  carteira: WalletState;
  /** 'rede' when balances and permissions were read from a real chain; absent for the fixture world. */
  fonte?: 'rede';
  /** Block the real-chain state was read at. */
  bloco?: bigint;
}

export const key = (a: string, b: string) => `${a.toLowerCase()}|${b.toLowerCase()}`;

/** A fresh, mutable copy of the fixture world. */
export function loadWorld(): World {
  const tokens = new Map<string, TokenInfo>();
  for (const t of tokensFixture.tokens) tokens.set(t.endereco.toLowerCase(), { ...t, endereco: t.endereco.toLowerCase(), tipo: t.tipo as TokenKind });
  const nativo = { ...tokensFixture.nativo };

  const saldos = new Map<string, bigint>();
  let nativoSaldo = 0n;
  for (const [k, v] of Object.entries(walletFixture.saldos as Record<string, string>)) {
    if (k === nativo.simbolo) {
      nativoSaldo = parseUnits(v, nativo.decimais);
      continue;
    }
    const t = tokens.get(k.toLowerCase());
    if (!t) throw new Error(`wallet fixture: unknown token ${k}`);
    saldos.set(t.endereco, parseUnits(v, t.decimais));
  }

  const nfts = new Map<string, Map<bigint, bigint>>();
  for (const [col, ids] of Object.entries(walletFixture.nfts as Record<string, string[]>)) {
    nfts.set(col.toLowerCase(), new Map(ids.map((id) => [BigInt(id), 1n])));
  }

  const permissoes = new Map<string, bigint>();
  for (const p of walletFixture.permissoes) {
    const t = tokens.get(p.token.toLowerCase());
    if (!t) throw new Error(`wallet fixture: unknown token ${p.token}`);
    permissoes.set(key(p.token, p.gastador), parseUnits(p.valor, t.decimais));
  }

  return {
    rede: tokensFixture.rede,
    chainId: tokensFixture.chainId,
    nativo,
    tokens,
    carteira: {
      endereco: walletFixture.endereco.toLowerCase(),
      rotulo: walletFixture.rotulo,
      nativo: nativoSaldo,
      saldos,
      nfts,
      permissoes,
      permit2: new Map(),
      operadores: new Set(walletFixture.operadores.map((o) => key(o.colecao, o.operador))),
    },
  };
}

/** Public view of the test wallet for the /carteira card. */
export interface WalletView {
  endereco: string;
  rotulo: string;
  rede: string;
  saldos: { ativo: string; nome: string; valor: string }[];
}

/** Balances of the test wallet, formatted for display (native first, then tokens and NFTs). */
export function walletView(world: World = loadWorld()): WalletView {
  const w = world.carteira;
  const saldos: WalletView['saldos'] = [
    { ativo: world.nativo.simbolo, nome: world.nativo.nome, valor: formatAmount(w.nativo, { simbolo: world.nativo.simbolo, decimais: world.nativo.decimais }) },
  ];
  for (const [addr, v] of w.saldos) {
    const t = world.tokens.get(addr);
    if (t) saldos.push({ ativo: t.simbolo, nome: t.nome, valor: formatAmount(v, { simbolo: t.simbolo, decimais: t.decimais }) });
  }
  for (const [addr, ids] of w.nfts) {
    const t = world.tokens.get(addr);
    if (t) saldos.push({ ativo: t.simbolo, nome: t.nome, valor: describeNfts(ids) });
  }
  return { endereco: checksum(w.endereco), rotulo: w.rotulo, rede: world.rede, saldos };
}

/** "3 itens (#7, #12, #31)" / "nenhum item". */
export function describeNfts(ids: Map<bigint, bigint>): string {
  const owned = [...ids].filter(([, n]) => n > 0n);
  if (owned.length === 0) return 'nenhum item';
  const total = owned.reduce((a, [, n]) => a + n, 0n);
  const list = owned.map(([id, n]) => (n > 1n ? `#${id} ×${n}` : `#${id}`)).join(', ');
  return `${total} ${total === 1n ? 'item' : 'itens'} (${list})`;
}

/** Decimals and symbol of an ERC-20 in the token list; null for NFTs, Permit2 and unknown contracts. */
export function unitOf(world: World, token: string | null): AmountUnit | null {
  if (!token) return null;
  const t = world.tokens.get(token.toLowerCase());
  return t && t.tipo === 'erc20' ? { simbolo: t.simbolo, decimais: t.decimais } : null;
}

export function nativeUnit(world: World): AmountUnit {
  return { simbolo: world.nativo.simbolo, decimais: world.nativo.decimais };
}

/** "USDC", or "token 0x1234…abcd" when the contract is not in the token list. */
export function symbolOf(world: World, token: string): string {
  return world.tokens.get(token.toLowerCase())?.simbolo ?? `token ${shortAddress(token)}`;
}

/** "Coleção Arte Digital (teste)", or "coleção 0x1234…abcd". */
export function collectionName(world: World, col: string): string {
  return world.tokens.get(col.toLowerCase())?.nome ?? `coleção ${shortAddress(col)}`;
}

/** Number of NFT units the test wallet holds in a collection. */
export function nftCount(world: World, col: string): bigint {
  const c = col.toLowerCase();
  const known = [...(world.carteira.nfts.get(c)?.values() ?? [])].reduce((a, b) => a + b, 0n);
  const held = world.carteira.nftQuantidade?.get(c);
  return held !== undefined && held > known ? held : known;
}
