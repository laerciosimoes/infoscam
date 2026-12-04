import { deriveBrand } from '../analyzers/brand';
import { makeSignal, type Signal } from '../analyzers/signal';
import { linaTransacao, type AcaoTransacao } from '../lina/templates';
import type { SignedRegistry } from '../registry/types';
import { verifyRegistry } from '../registry/verify';
import { findRevoked } from '../oracle';
import { maxRisco, RANK, scoreSignals, UNCONFIRMED, type Risco } from '../risk/engine';
import { decodeTransaction, type Decoded, type Effect, type Param, type TxInput, type TxKind } from './decode';
import { checksum, formatAmount, formatDate, isForever, isUnlimited, lc, shortAddress } from './format';
import { simulate, type SimRow } from './simulate';
import { collectionName, loadWorld, nativeUnit, nftCount, symbolOf, unitOf, type World } from './world';

/**
 * Pre-sign check: decode → name the counterparties from the signed registry → simulate on the
 * fixture wallet → score with the risk engine (carteira group + Regra 2 floors) → Lina sentence.
 * Fail-closed: an untrusted registry means nothing is official, so every counterparty is unknown.
 */

export interface TxAssessment {
  tipo: TxInput['modo'];
  rede: string;
  carteira: { endereco: string; rotulo: string };
  kind: TxKind;
  funcao: string | null;
  parametros: Param[];
  contrato: { endereco: string; nome: string; oficial: boolean } | null;
  /** Before/after rows of the simulation. */
  efeitos: SimRow[];
  falharia: boolean;
  risco: Risco;
  motivos: string[];
  lina: string;
  registro: { versao: number | null; assinatura_valida: boolean; dentro_da_validade: boolean };
  /** 'demo': fictional test wallet; 'rede': balances and permissions read from a real chain. */
  fonte: 'demo' | 'rede';
  /** Block the real-chain state was read at (decimal), or null for the demo. */
  bloco: string | null;
  /** eth_call of the transaction from the wallet, on the real chain (calls only); null when not run. */
  execucao: { recusada: boolean; motivo?: string } | null;
  /** Internal only (tests, metrics). Never sent to the public: use publicTxAssessment(). */
  pontuacao: number;
}

export type PublicTxAssessment = Omit<TxAssessment, 'pontuacao'>;

export const MOTIVO_CONTRATO_OFICIAL = 'operação com contrato oficial';
export const MOTIVO_PERMIT = 'assinatura fora da rede, sem taxa e sem aviso: quem tiver a assinatura pode usar a permissão sem você ver nada na carteira';

interface Evaluated {
  signals: Signal[];
  notas: string[];
  acao: AcaoTransacao;
}

function worst(signals: Signal[]): number {
  return signals.reduce((m, s) => Math.max(m, s.decisivo ? RANK[s.decisivo] : 0), -1);
}

export interface AssessTxOptions {
  minRegistryVersion?: number;
}

export function assessTransaction(
  input: TxInput,
  signedRegistry: SignedRegistry,
  now: Date,
  world: World = loadWorld(),
  opts: AssessTxOptions = {},
): TxAssessment {
  const check = verifyRegistry(signedRegistry, now, { minVersion: opts.minRegistryVersion });
  const trusted = check.ok && !!check.payload;
  const official = new Map<string, string>();
  if (trusted && check.payload) {
    for (const e of [...check.payload.wallets, ...check.payload.contracts]) {
      if (e.network === world.rede && !findRevoked(check.payload, ['wallet', 'contract'], lc(e.address))) {
        official.set(lc(e.address), e.label);
      }
    }
  }
  const brand = deriveBrand(trusted ? (check.payload ?? null) : null);
  const W = world.carteira.endereco;

  const isOfficial = (a: string) => official.has(a);
  const revokedEntry = (a: string) =>
    trusted && check.payload ? findRevoked(check.payload, ['wallet', 'contract'], lc(a)) : undefined;
  const quem = (a: string): string => {
    const label = official.get(a);
    if (label) return label;
    if (a === W) return 'sua própria carteira';
    const t = world.tokens.get(a);
    return t ? `${t.nome} (${shortAddress(a)})` : shortAddress(a);
  };

  const decoded: Decoded = decodeTransaction(input, world, now);
  const sim = simulate(decoded, world, quem);
  const assinatura = decoded.modo === 'assinatura';

  /** A request that already expired: harmless, but still worth a warning when the spender is unknown. */
  function expired(gastador: string, signals: Signal[], notas: string[]): Evaluated {
    if (!isOfficial(gastador)) {
      signals.push(makeSignal('carteira_destino_desconhecido', `pedido de permissão para ${shortAddress(gastador)}, fora do registro oficial (já expirou)`));
    }
    return { signals, notas, acao: { tipo: 'expirada' } };
  }

  function evalEffect(e: Effect, idx: number): Evaluated {
    const signals: Signal[] = [];
    const notas: string[] = [];
    switch (e.tipo) {
      case 'envio':
      case 'envio_nft': {
        const quantia =
          e.tipo === 'envio'
            ? formatAmount(e.quantia, e.ativo === 'nativo' ? nativeUnit(world) : unitOf(world, e.ativo))
            : e.quantia === 1n
              ? `o item #${e.id} da ${collectionName(world, e.colecao)}`
              : `${e.quantia} unidades do item #${e.id} da ${collectionName(world, e.colecao)}`;
        if (e.para === W) return { signals, notas, acao: { tipo: 'nada' } };
        if (e.de !== W) {
          // Moving someone else's assets: never "official" reassurance, and the test wallet does not change.
          signals.push(makeSignal('carteira_destino_desconhecido', `move ativos de outra carteira (${shortAddress(e.de)}) para ${quem(e.para)}; o saldo da sua carteira não muda`));
          return { signals, notas, acao: { tipo: 'move_terceiros', de: shortAddress(e.de), quem: quem(e.para), quantia } };
        }
        const oficial = isOfficial(e.para);
        if (oficial) signals.push(makeSignal('carteira_contrato_oficial', `destino consta no registro oficial (${quem(e.para)})`));
        else signals.push(makeSignal('carteira_destino_desconhecido', `envia ${quantia} para ${shortAddress(e.para)}, endereço que não consta no registro oficial`));
        return { signals, notas, acao: { tipo: 'envio', quem: quem(e.para), quantia, oficial } };
      }
      case 'emissao': {
        const quantia = formatAmount(e.quantia, unitOf(world, e.token));
        const oficial = isOfficial(e.token);
        if (oficial) {
          signals.push(makeSignal('carteira_contrato_oficial', `emissão de ${quantia} pelo contrato oficial (${quem(e.token)})`));
        } else {
          signals.push(
            makeSignal('carteira_destino_desconhecido', `chamada de emissão (${quantia}) em contrato fora do registro oficial (${shortAddress(e.token)})`),
          );
        }
        return { signals, notas, acao: { tipo: 'emissao', quem: quem(e.token), quantia, oficial } };
      }
      case 'saque_assinado': {
        if (assinatura) signals.push(makeSignal('carteira_permit', MOTIVO_PERMIT));
        if (e.expirado) return expired(e.gastador, signals, notas);
        const sym = symbolOf(world, e.token);
        const fmt = formatAmount(e.quantia, unitOf(world, e.token));
        const quantia = isUnlimited(e.quantia) ? `todo o seu saldo de ${sym}` : `até ${fmt}`;
        const oficial = isOfficial(e.gastador);
        if (oficial) {
          signals.push(makeSignal('carteira_contrato_oficial', `${quem(e.gastador)}, que consta no registro oficial, poderia transferir uma vez ${quantia}`));
        } else {
          // A one-shot transfer to a recipient the spender chooses: as bad as an unlimited approval.
          signals.push(
            makeSignal('carteira_aprovacao_ilimitada', `assinatura que permite a ${shortAddress(e.gastador)} transferir uma vez ${quantia} para quem ele escolher; o endereço não consta no registro oficial`),
          );
        }
        return { signals, notas, acao: { tipo: 'saque', quem: quem(e.gastador), quantia, oficial } };
      }
      case 'permissao': {
        const permit2 = e.via === 'permit2';
        const sym = symbolOf(world, e.token);
        if (assinatura) signals.push(makeSignal('carteira_permit', MOTIVO_PERMIT));
        if (e.expirado) return expired(e.gastador, signals, notas);
        if (e.modo === 'somar' && e.quantia === 0n) {
          notas.push(`não altera a permissão de ${quem(e.gastador)} sobre ${sym}`);
          return { signals, notas, acao: { tipo: 'nada' } };
        }
        const foreign = e.dono !== W;
        // Single source of truth for the resulting allowance: the simulation (own wallet only).
        const resulting = sim.permissoes.get(idx)?.depois ?? e.quantia;
        if (resulting === 0n) {
          notas.push(`remove a permissão de ${quem(e.gastador)} sobre ${sym}`);
          return { signals, notas, acao: { tipo: 'revogacao', quem: quem(e.gastador), ativo: sym } };
        }
        const unit = unitOf(world, e.token);
        const fmt = formatAmount(resulting, unit, { permit2 });
        const unlimited = isUnlimited(resulting, { permit2 });
        const balance = world.carteira.saldos.get(e.token) ?? 0n;
        // "≥ balance" only makes sense for a known token the test wallet actually holds.
        const coversBalance = !foreign && !!unit && balance > 0n && resulting >= balance;
        const dono = foreign ? shortAddress(e.dono) : undefined;
        const exp = e.expiracao;
        const prazo = !permit2 || exp === undefined || isForever(exp) ? 'até ser revogada' : exp === 0n ? 'durante esta transação' : `até ${formatDate(exp)}`;
        if (isOfficial(e.gastador)) {
          if (unlimited) {
            signals.push(makeSignal('carteira_aprovacao_ampla', `permissão ilimitada de ${sym} para ${quem(e.gastador)}: mesmo sendo oficial, prefira aprovar só o valor da operação`));
            return { signals, notas, acao: { tipo: 'acesso_total_oficial', quem: quem(e.gastador), ativo: sym } };
          }
          signals.push(makeSignal('carteira_contrato_oficial', `permissão para ${quem(e.gastador)}, que consta no registro oficial, usar até ${fmt}`));
          return { signals, notas, acao: { tipo: 'permissao', quem: quem(e.gastador), quantia: fmt, oficial: true, ...(dono ? { dono } : {}) } };
        }
        if (unlimited || coversBalance) {
          // Regra 2: unlimited or ≥ balance approval to a spender outside the registry.
          signals.push(
            makeSignal(
              'carteira_aprovacao_ilimitada',
              unlimited
                ? `permissão ILIMITADA de ${sym} para ${shortAddress(e.gastador)}, que não consta no registro oficial`
                : `permissão para ${shortAddress(e.gastador)} gastar ${fmt}, todo o seu saldo de ${sym} ou mais; o endereço não consta no registro oficial`,
            ),
          );
          return { signals, notas, acao: { tipo: 'acesso_total', quem: quem(e.gastador), ativo: sym, prazo, ...(dono ? { dono } : {}) } };
        }
        signals.push(makeSignal('carteira_destino_desconhecido', `permissão para ${shortAddress(e.gastador)} gastar até ${fmt}; o endereço não consta no registro oficial`));
        return { signals, notas, acao: { tipo: 'permissao', quem: quem(e.gastador), quantia: fmt, oficial: false, ...(dono ? { dono } : {}) } };
      }
      case 'permissao_nft': {
        const item = `o item #${e.id} da ${collectionName(world, e.colecao)}`;
        if (/^0x0{40}$/.test(e.gastador)) {
          notas.push(`remove a permissão avulsa sobre ${item}`);
          return { signals, notas, acao: { tipo: 'revogacao', quem: 'quem tinha permissão', ativo: item } };
        }
        if (isOfficial(e.gastador)) {
          signals.push(makeSignal('carteira_contrato_oficial', `permissão para ${quem(e.gastador)}, que consta no registro oficial, mover ${item}`));
          return { signals, notas, acao: { tipo: 'permissao', quem: quem(e.gastador), quantia: item, oficial: true } };
        }
        signals.push(makeSignal('carteira_destino_desconhecido', `permissão para ${shortAddress(e.gastador)} mover ${item}; o endereço não consta no registro oficial`));
        return { signals, notas, acao: { tipo: 'permissao', quem: quem(e.gastador), quantia: item, oficial: false } };
      }
      case 'operador': {
        const col = collectionName(world, e.colecao);
        if (!e.aprovado) {
          notas.push(`remove a permissão de ${quem(e.operador)} sobre os itens da ${col}`);
          return { signals, notas, acao: { tipo: 'revogacao', quem: quem(e.operador), ativo: `os itens da ${col}` } };
        }
        if (isOfficial(e.operador)) {
          signals.push(makeSignal('carteira_aprovacao_ampla', `${quem(e.operador)} poderia mover todos os seus itens da ${col}: mesmo sendo oficial, só autorize se você pediu`));
          return { signals, notas, acao: { tipo: 'operador_oficial', quem: quem(e.operador), colecao: col } };
        }
        // Regra 2: operator approval for an address outside the registry.
        signals.push(makeSignal('carteira_operador_nft', `${shortAddress(e.operador)} poderia mover TODOS os seus itens da ${col}; o endereço não consta no registro oficial`));
        return { signals, notas, acao: { tipo: 'operador', quem: quem(e.operador), colecao: col, itens: Number(nftCount(world, e.colecao)) } };
      }
    }
  }

  const evaluated = decoded.efeitos.map(evalEffect);
  const signals: Signal[] = evaluated.flatMap((x) => x.signals);
  const notas: string[] = [...evaluated.flatMap((x) => x.notas), ...decoded.notas, ...sim.notas];

  // Contract-level facts.
  const c = decoded.contrato;
  let contratoDesconhecido = false;
  const cRevoked = c ? revokedEntry(c) : undefined;
  if (cRevoked) {
    contratoDesconhecido = true;
    signals.push(
      makeSignal(
        'registro_item_revogado',
        `contrato ${shortAddress(c!)} foi REVOGADO no registro oficial em ${cRevoked.revoked_at.slice(0, 10)}: ${cRevoked.reason}`,
      ),
    );
  } else if (c && isOfficial(c)) {
    signals.push(makeSignal('carteira_contrato_oficial', `${MOTIVO_CONTRATO_OFICIAL} (${quem(c)})`));
  } else if (c && decoded.entendida && !world.tokens.has(c)) {
    contratoDesconhecido = true;
    signals.push(makeSignal('carteira_destino_desconhecido', `contrato desconhecido: ${shortAddress(c)} não consta no registro oficial nem na lista de tokens`));
  }
  if (!decoded.entendida) {
    signals.push(makeSignal('carteira_funcao_desconhecida', decoded.motivoDesconhecida ?? 'função desconhecida: não foi possível entender esta transação'));
  }

  const scored = scoreSignals(signals);
  let risco = scored.risco;
  const extra: string[] = [];
  // A signature for another chain, or for any chain, is not what this demo can simulate.
  if (decoded.outraRede || decoded.semChainId) risco = maxRisco(risco, 'atencao');
  if (!trusted) {
    risco = maxRisco(risco, UNCONFIRMED.floor);
    extra.push(UNCONFIRMED.motivo);
  }

  const ranked = [...signals].sort((a, b) => Number(!!b.decisivo) - Number(!!a.decisivo) || b.peso - a.peso);
  const motivos = [
    ...new Set([
      ...ranked.filter((s) => s.peso > 0).map((s) => s.motivo),
      ...sim.motivosFalha,
      ...notas,
      ...extra,
      ...ranked.filter((s) => s.peso === 0).map((s) => s.motivo),
    ]),
  ];

  // Lina talks about the most dangerous effect (first one on ties).
  let acao: AcaoTransacao = { tipo: 'nada' };
  if (!decoded.entendida) acao = { tipo: 'desconhecida' };
  else {
    let best = -2;
    for (const ev of evaluated) {
      const w = ev.acao.tipo === 'nada' ? -2 : worst(ev.signals);
      if (w > best) {
        best = w;
        acao = ev.acao;
      }
    }
  }

  const lina = linaTransacao({
    risco,
    acao,
    assinatura,
    falharia: sim.falharia,
    registroNaoConfirmado: !trusted,
    contexto: { contratoDesconhecido, outraRede: decoded.outraRede, semChainId: decoded.semChainId },
    // On a real chain the demo institution is not the counterparty: Lina speaks generically.
    empresa: trusted && world.fonte !== 'rede' ? brand.displayName || undefined : undefined,
  });

  return {
    tipo: decoded.modo,
    rede: world.rede,
    carteira: { endereco: checksum(W), rotulo: world.carteira.rotulo },
    kind: decoded.kind,
    funcao: decoded.funcao,
    parametros: decoded.parametros,
    contrato: c ? { endereco: checksum(c), nome: official.get(c) ?? world.tokens.get(c)?.nome ?? 'contrato desconhecido', oficial: isOfficial(c) } : null,
    efeitos: sim.linhas,
    falharia: sim.falharia,
    risco,
    motivos,
    lina,
    registro: {
      versao: check.payload?.version ?? null,
      assinatura_valida: check.signatureValid,
      dentro_da_validade: check.ok,
    },
    fonte: world.fonte === 'rede' ? 'rede' : 'demo',
    bloco: world.bloco !== undefined ? world.bloco.toString() : null,
    execucao: null,
    pontuacao: scored.score,
  };
}

/** What the public API may send: everything except the numeric score. */
export function publicTxAssessment(r: TxAssessment): PublicTxAssessment {
  const { pontuacao: _omit, ...rest } = r;
  return rest;
}
