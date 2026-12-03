import type { Decoded } from './decode';
import { formatAmount, formatDate, isForever, MAX_UINT256, shortAddress } from './format';
import { collectionName, describeNfts, key, nativeUnit, symbolOf, unitOf, type WalletState, type World } from './world';

/**
 * Deterministic simulation over the fixture wallet: applies the decoded effects to a copy of the
 * wallet state and reports before/after for every balance, allowance and operator approval touched.
 * A call that would revert (insufficient balance, item not owned) changes nothing on-chain, so its
 * rows show "depois" equal to "antes" and the result carries `falharia`. Expired permissions are
 * shown but never as granted.
 */

export interface SimRow {
  ativo: string;
  antes: string;
  depois: string;
  tipo: 'saldo' | 'permissao' | 'operador';
}

export interface Simulation {
  linhas: SimRow[];
  falharia: boolean;
  motivosFalha: string[];
  notas: string[];
  /**
   * Effect index → allowance before and the allowance the effect asks for (for `permissao` effects
   * on the test wallet). The single source for both the table and the risk assessment.
   */
  permissoes: Map<number, { antes: bigint; depois: bigint }>;
}

/** How a counterparty is named in rows: registry label, token-list name, or short address. */
export type Namer = (addr: string) => string;

export const FALHA_SALDO = 'saldo insuficiente; a transação falharia';
export const FALHA_ITEM = 'você não tem este item; a transação falharia';

function cloneState(s: WalletState): WalletState {
  return {
    ...s,
    saldos: new Map(s.saldos),
    nfts: new Map([...s.nfts].map(([k, v]) => [k, new Map(v)])),
    permissoes: new Map(s.permissoes),
    permit2: new Map(s.permit2),
    operadores: new Set(s.operadores),
    ...(s.nftQuantidade ? { nftQuantidade: new Map(s.nftQuantidade) } : {}),
  };
}

function permitExpiry(exp: bigint): string {
  if (exp === 0n) return 'só nesta transação';
  if (isForever(exp)) return 'sem prazo';
  return `até ${formatDate(exp)}`;
}

export function simulate(decoded: Decoded, world: World, nome: Namer): Simulation {
  const orig = world.carteira;
  const mut = cloneState(orig);
  const W = orig.endereco;
  const rows = new Map<string, { ativo: string; tipo: SimRow['tipo']; render: (s: WalletState) => string }>();
  const motivosFalha: string[] = [];
  const notas: string[] = [];
  const permissoes = new Map<number, { antes: bigint; depois: bigint }>();
  const fail = (m: string) => {
    if (!motivosFalha.includes(m)) motivosFalha.push(m);
  };
  const balanceRow = (ativo: 'nativo' | string) => {
    const nativo = ativo === 'nativo';
    const unit = nativo ? nativeUnit(world) : unitOf(world, ativo);
    rows.set(`saldo:${ativo}`, {
      ativo: nativo ? world.nativo.simbolo : symbolOf(world, ativo),
      tipo: 'saldo',
      render: (s) => formatAmount(nativo ? s.nativo : (s.saldos.get(ativo) ?? 0n), unit),
    });
  };

  decoded.efeitos.forEach((e, idx) => {
    switch (e.tipo) {
      case 'envio': {
        const nativo = e.ativo === 'nativo';
        const get = (s: WalletState) => (nativo ? s.nativo : (s.saldos.get(e.ativo) ?? 0n));
        const set = (s: WalletState, v: bigint) => {
          if (nativo) s.nativo = v;
          else s.saldos.set(e.ativo, v);
        };
        if (e.de !== W && e.para !== W) {
          notas.push(`move ativos de outra carteira (${shortAddress(e.de)}); o saldo da sua carteira não muda`);
          return;
        }
        balanceRow(e.ativo);
        if (e.de === W) {
          if (get(mut) < e.quantia) fail(FALHA_SALDO);
          else set(mut, get(mut) - e.quantia);
        }
        if (e.para === W) set(mut, get(mut) + e.quantia);
        return;
      }
      case 'emissao': {
        if (e.para !== W) return;
        balanceRow(e.token);
        mut.saldos.set(e.token, (mut.saldos.get(e.token) ?? 0n) + e.quantia);
        return;
      }
      case 'envio_nft': {
        if (e.de !== W && e.para !== W) {
          notas.push(`move itens de outra carteira (${shortAddress(e.de)}); a sua carteira não muda`);
          return;
        }
        const col = e.colecao;
        rows.set(`nft:${col}`, { ativo: collectionName(world, col), tipo: 'saldo', render: (s) => describeNfts(s.nfts.get(col) ?? new Map()) });
        const items = mut.nfts.get(col) ?? new Map<bigint, bigint>();
        mut.nfts.set(col, items);
        if (e.de === W) {
          const have = items.get(e.id) ?? 0n;
          if (have < e.quantia || e.quantia === 0n) fail(FALHA_ITEM);
          else items.set(e.id, have - e.quantia);
        }
        if (e.para === W) items.set(e.id, (items.get(e.id) ?? 0n) + e.quantia);
        return;
      }
      case 'saque_assinado': {
        if (e.dono !== W) return;
        // Worst case: the spender pulls the whole permitted amount (capped by the balance).
        balanceRow(e.token);
        if (e.expirado) return;
        const bal = mut.saldos.get(e.token) ?? 0n;
        mut.saldos.set(e.token, e.quantia >= bal ? 0n : bal - e.quantia);
        return;
      }
      case 'permissao': {
        if (e.dono !== W) return; // decode already notes that the permission is for another wallet
        const k = key(e.token, e.gastador);
        const unit = unitOf(world, e.token);
        if (e.via === 'permit2') {
          const before = mut.permit2.get(k)?.valor ?? 0n;
          permissoes.set(idx, { antes: before, depois: e.quantia });
          rows.set(`p2:${k}`, {
            ativo: `${symbolOf(world, e.token)} via Permit2 → ${nome(e.gastador)}`,
            tipo: 'permissao',
            render: (s) => {
              const p = s.permit2.get(k);
              return !p || p.valor === 0n ? 'nenhuma' : `${formatAmount(p.valor, unit, { permit2: true })}, ${permitExpiry(p.expiracao)}`;
            },
          });
          if (!e.expirado) mut.permit2.set(k, { valor: e.quantia, expiracao: e.expiracao ?? 0n });
        } else {
          const before = mut.permissoes.get(k) ?? 0n;
          const next = e.modo === 'somar' ? before + e.quantia : e.quantia;
          permissoes.set(idx, { antes: before, depois: next });
          rows.set(`perm:${k}`, {
            ativo: `${symbolOf(world, e.token)} → ${nome(e.gastador)}`,
            tipo: 'permissao',
            render: (s) => {
              const v = s.permissoes.get(k) ?? 0n;
              return v === 0n ? 'nenhuma' : formatAmount(v, unit);
            },
          });
          if (next > MAX_UINT256) fail('a permissão passaria do limite; a transação falharia');
          else if (!e.expirado) mut.permissoes.set(k, next);
        }
        return;
      }
      case 'permissao_nft': {
        const col = e.colecao;
        const owned = (orig.nfts.get(col)?.get(e.id) ?? 0n) > 0n;
        const revoga = /^0x0{40}$/.test(e.gastador);
        rows.set(`nftperm:${col}|${e.id}`, {
          ativo: `${collectionName(world, col)} #${e.id} → ${nome(e.gastador)}`,
          tipo: 'permissao',
          render: (s) => (s === orig || revoga ? 'sem acesso' : 'pode mover este item'),
        });
        if (!owned) fail(FALHA_ITEM);
        return;
      }
      case 'operador': {
        const col = e.colecao;
        const k = key(col, e.operador);
        rows.set(`op:${k}`, {
          ativo: `${collectionName(world, col)}: operador ${nome(e.operador)}`,
          tipo: 'operador',
          render: (s) => {
            if (!s.operadores.has(k)) return 'sem acesso';
            const known = [...(s.nfts.get(col)?.values() ?? [])].reduce((a, b) => a + b, 0n);
            const held = s.nftQuantidade?.get(col);
            const n = held !== undefined && held > known ? held : known;
            return n > 0n ? `pode mover TODOS os seus ${n} itens` : 'pode mover todos os itens da coleção';
          },
        });
        if (e.aprovado) mut.operadores.add(k);
        else mut.operadores.delete(k);
        return;
      }
    }
  });

  const falharia = motivosFalha.length > 0;
  const linhas: SimRow[] = [...rows.values()].map((r) => ({
    ativo: r.ativo,
    tipo: r.tipo,
    antes: r.render(orig),
    // A reverted transaction changes nothing.
    depois: falharia ? r.render(orig) : r.render(mut),
  }));
  return { linhas, falharia, motivosFalha, notas, permissoes };
}
