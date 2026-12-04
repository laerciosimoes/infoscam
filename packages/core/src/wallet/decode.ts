import { decodeFunctionData, type Hex } from 'viem';
import { BY_SELECTOR, TYPED_SCHEMAS, type FuncId, type StructFields, type TypedSchema } from './abis';
import { checkAddress, checksum, formatAmount, formatDate, isForever, lc, MAX_UINT256, type AmountUnit } from './format';
import { nativeUnit, unitOf, type World } from './world';

/** What the wallet is about to do: an on-chain call, or an off-chain EIP-712 signature. */
export type TxInput =
  | { modo: 'chamada'; rede: string; para: string; data: Hex; valor: bigint }
  | { modo: 'assinatura'; rede: string; typedData: TypedDataInput };

export interface TypedDataInput {
  domain: Record<string, unknown>;
  types: Record<string, readonly { name: string; type: string }[]>;
  primaryType: string;
  message: Record<string, unknown>;
}

/** Input that passed the request schema but is not a valid instance of what it claims to be (→ 400). */
export class TxInputError extends Error {}

export type TxKind =
  | 'transferencia_nativa'
  | 'transferencia'
  | 'transferencia_nft'
  | 'aprovacao'
  | 'aprovacao_nft'
  | 'operador_nft'
  | 'aprovacao_permit2'
  | 'permit'
  | 'permit2_assinatura'
  | 'permit2_transferencia'
  | 'emissao_cota'
  | 'vazia'
  | 'desconhecida';

/** Normalized effect of the transaction. Addresses are lowercase; amounts in base units. */
export type Effect =
  | { tipo: 'envio'; ativo: 'nativo' | string; de: string; para: string; quantia: bigint }
  | { tipo: 'emissao'; token: string; para: string; quantia: bigint }
  | { tipo: 'envio_nft'; colecao: string; de: string; para: string; id: bigint; quantia: bigint }
  | {
      tipo: 'permissao';
      token: string;
      gastador: string;
      quantia: bigint;
      /** `somar` for increaseAllowance. */
      modo: 'definir' | 'somar';
      via: 'erc20' | 'permit' | 'permit2';
      /** Wallet whose tokens the permission covers. */
      dono: string;
      /** Permit2 only: allowance expiration in unix seconds. */
      expiracao?: bigint;
      /** Deadline/expiration already passed: the permission would not take effect. */
      expirado?: boolean;
    }
  /** Permit2 SignatureTransfer: a one-shot transfer of up to `quantia` to a recipient chosen by `gastador`. */
  | { tipo: 'saque_assinado'; token: string; gastador: string; quantia: bigint; dono: string; expirado?: boolean }
  | { tipo: 'permissao_nft'; colecao: string; gastador: string; id: bigint }
  | { tipo: 'operador'; colecao: string; operador: string; aprovado: boolean };

export interface Param {
  nome: string;
  tipo: string;
  valor: string;
}

export interface Decoded {
  modo: TxInput['modo'];
  kind: TxKind;
  /** Signature shown to the investor, e.g. "approve(address spender, uint256 amount)"; null if none. */
  funcao: string | null;
  parametros: Param[];
  /** Contract called (or EIP-712 verifyingContract), lowercase; null when there is none. */
  contrato: string | null;
  /** Recipient of a plain native transfer (no calldata), lowercase. */
  destinatario: string | null;
  efeitos: Effect[];
  /** False for unknown selectors, undecodable data, unknown or non-standard typed-data types. */
  entendida: boolean;
  motivoDesconhecida?: string;
  /** Typed data signed for a chainId other than the demo network. */
  outraRede: boolean;
  /** Typed data without domain.chainId: valid on any network. */
  semChainId: boolean;
  /** At least one deadline/expiration already passed. */
  expirada: boolean;
  /** Extra facts worth telling the investor (other chain, signature for another wallet, ...). */
  notas: string[];
}

const UNDECODABLE = 'não foi possível entender esta transação';
export const NOTA_EXPIRADA = 'já expirou; não teria efeito';
export const NOTA_SEM_CHAIN_ID = 'a assinatura não diz a rede (sem chainId): vale em qualquer rede';
export const NOTA_ESTRUTURA = 'estrutura diferente do padrão';
export const NOTA_TOKEN_DESCONHECIDO = 'tipo do token desconhecido (pode ser um NFT)';

function showAmount(amount: bigint, unit: AmountUnit | null, opts: { permit2?: boolean } = {}): string {
  const f = formatAmount(amount, unit, opts);
  return f === 'ilimitado' && amount === MAX_UINT256 ? 'ilimitado (MAX_UINT256)' : f;
}

function showExpiration(exp: bigint, expired: boolean): string {
  if (exp === 0n) return 'só durante a própria transação';
  if (isForever(exp)) return 'nunca expira';
  return `expira em ${formatDate(exp)}${expired ? ' (já expirou)' : ''}`;
}

function showDeadline(ts: bigint, expired: boolean): string {
  if (isForever(ts)) return 'sem prazo de vencimento (vale até ser revogada)';
  return `assinatura vale até ${formatDate(ts)}${expired ? ' (já expirou)' : ''}`;
}

const nowSeconds = (now: Date) => BigInt(Math.floor(now.getTime() / 1000));
/** A deadline in the past (forever-ish values never expire). */
const passed = (ts: bigint, now: bigint) => !isForever(ts) && ts < now;

function baseDecoded(modo: TxInput['modo']) {
  return { modo, destinatario: null, outraRede: false, semChainId: false, expirada: false, notas: [] as string[] };
}

// --- On-chain calls ------------------------------------------------------------------------

export function decodeCall(input: Extract<TxInput, { modo: 'chamada' }>, world: World, now: Date): Decoded {
  const to = lc(input.para);
  const data = input.data.toLowerCase() as Hex;
  const W = world.carteira.endereco;
  const nowS = nowSeconds(now);
  const efeitos: Effect[] = [];
  const parametros: Param[] = [];
  if (input.valor > 0n) {
    efeitos.push({ tipo: 'envio', ativo: 'nativo', de: W, para: to, quantia: input.valor });
    parametros.push({ nome: 'valor enviado', tipo: world.nativo.simbolo, valor: showAmount(input.valor, nativeUnit(world)) });
  }
  const base = { ...baseDecoded('chamada'), contrato: to as string | null };

  if (data === '0x') {
    return { ...base, kind: input.valor > 0n ? 'transferencia_nativa' : 'vazia', funcao: null, parametros, contrato: null, destinatario: to, efeitos, entendida: true };
  }

  const unknown = (motivo: string): Decoded => ({ ...base, kind: 'desconhecida', funcao: null, parametros, efeitos, entendida: false, motivoDesconhecida: motivo });

  if (data.length < 10) return unknown(`${UNDECODABLE}: dados curtos demais para identificar a função`);
  const selector = data.slice(0, 10);
  const candidates = BY_SELECTOR.get(selector);
  if (!candidates?.[0]) return unknown(`função desconhecida (seletor ${selector}): ${UNDECODABLE}`);
  const f = candidates[0];

  let args: readonly unknown[];
  try {
    args = (decodeFunctionData({ abi: [f.abi], data }).args ?? []) as readonly unknown[];
  } catch {
    return unknown(`${UNDECODABLE}: os parâmetros de ${f.abi.name} estão corrompidos`);
  }

  const token = world.tokens.get(to);
  const isNft = token?.tipo === 'erc721' || token?.tipo === 'erc1155';
  const unit = unitOf(world, to);
  const a = (i: number) => lc(String(args[i]));
  const n = (i: number) => args[i] as bigint;
  const addrParam = (nome: string, v: string): Param => ({ nome, tipo: 'address', valor: checksum(v) });
  const notas = base.notas;
  let expirada = false;
  const ok = (kind: TxKind, assinatura: string, ps: Param[], es: Effect[]): Decoded => ({
    ...base,
    kind,
    funcao: assinatura,
    parametros: [...ps, ...parametros],
    efeitos: [...efeitos, ...es],
    entendida: true,
    expirada,
  });
  // approve/transferFrom share selectors between ERC-20 and ERC-721: without the token list we cannot tell.
  if (!token && (f.id === 'approve' || f.id === 'transferFrom')) notas.push(NOTA_TOKEN_DESCONHECIDO);

  const id: FuncId = f.id;
  switch (id) {
    case 'transfer':
      return ok('transferencia', f.assinatura, [addrParam('to', a(0)), { nome: 'amount', tipo: 'uint256', valor: showAmount(n(1), unit) }], [
        { tipo: 'envio', ativo: to, de: W, para: a(0), quantia: n(1) },
      ]);
    case 'transferFrom':
      if (isNft) {
        return ok('transferencia_nft', 'transferFrom(address from, address to, uint256 tokenId)', [addrParam('from', a(0)), addrParam('to', a(1)), { nome: 'tokenId', tipo: 'uint256', valor: `#${n(2)}` }], [
          { tipo: 'envio_nft', colecao: to, de: a(0), para: a(1), id: n(2), quantia: 1n },
        ]);
      }
      return ok('transferencia', f.assinatura, [addrParam('from', a(0)), addrParam('to', a(1)), { nome: 'amount', tipo: 'uint256', valor: showAmount(n(2), unit) }], [
        { tipo: 'envio', ativo: to, de: a(0), para: a(1), quantia: n(2) },
      ]);
    case 'approve':
      if (isNft) {
        return ok('aprovacao_nft', 'approve(address to, uint256 tokenId)', [addrParam('to', a(0)), { nome: 'tokenId', tipo: 'uint256', valor: `#${n(1)}` }], [
          { tipo: 'permissao_nft', colecao: to, gastador: a(0), id: n(1) },
        ]);
      }
      return ok('aprovacao', f.assinatura, [addrParam('spender', a(0)), { nome: 'amount', tipo: 'uint256', valor: showAmount(n(1), unit) }], [
        { tipo: 'permissao', token: to, gastador: a(0), quantia: n(1), modo: 'definir', via: 'erc20', dono: W },
      ]);
    case 'increaseAllowance':
      return ok('aprovacao', f.assinatura, [addrParam('spender', a(0)), { nome: 'addedValue', tipo: 'uint256', valor: showAmount(n(1), unit) }], [
        { tipo: 'permissao', token: to, gastador: a(0), quantia: n(1), modo: 'somar', via: 'erc20', dono: W },
      ]);
    case 'permit': {
      const dono = a(0);
      const deadline = n(3);
      expirada = passed(deadline, nowS);
      if (expirada) notas.push(`o prazo da permissão ${NOTA_EXPIRADA}`);
      if (dono !== W) notas.push(`a permissão é da carteira ${checksum(dono)}, não da ${world.fonte === 'rede' ? 'carteira analisada' : 'sua carteira de teste'}`);
      return ok('permit', f.assinatura, [
        addrParam('owner', dono),
        addrParam('spender', a(1)),
        { nome: 'value', tipo: 'uint256', valor: showAmount(n(2), unit) },
        { nome: 'deadline', tipo: 'uint256', valor: showDeadline(deadline, expirada) },
        { nome: 'v, r, s', tipo: 'assinatura', valor: 'assinatura do dono já incluída na chamada' },
      ], [{ tipo: 'permissao', token: to, gastador: a(1), quantia: n(2), modo: 'definir', via: 'permit', dono, expirado: expirada }]);
    }
    case 'setApprovalForAll': {
      const aprovado = args[1] === true;
      return ok('operador_nft', f.assinatura, [addrParam('operator', a(0)), { nome: 'approved', tipo: 'bool', valor: aprovado ? 'true (autoriza)' : 'false (revoga)' }], [
        { tipo: 'operador', colecao: to, operador: a(0), aprovado },
      ]);
    }
    case 'safeTransferFrom721':
    case 'safeTransferFrom721Data':
      return ok('transferencia_nft', f.assinatura, [addrParam('from', a(0)), addrParam('to', a(1)), { nome: 'tokenId', tipo: 'uint256', valor: `#${n(2)}` }], [
        { tipo: 'envio_nft', colecao: to, de: a(0), para: a(1), id: n(2), quantia: 1n },
      ]);
    case 'safeTransferFrom1155':
      return ok('transferencia_nft', f.assinatura, [
        addrParam('from', a(0)),
        addrParam('to', a(1)),
        { nome: 'id', tipo: 'uint256', valor: `#${n(2)}` },
        { nome: 'amount', tipo: 'uint256', valor: n(3).toString() },
      ], [{ tipo: 'envio_nft', colecao: to, de: a(0), para: a(1), id: n(2), quantia: n(3) }]);
    case 'safeBatchTransferFrom1155': {
      const ids = args[2] as readonly bigint[];
      const amounts = args[3] as readonly bigint[];
      if (ids.length !== amounts.length || ids.length === 0 || ids.length > 200) {
        return unknown(`${UNDECODABLE}: as listas de itens e quantidades de safeBatchTransferFrom não conferem`);
      }
      return ok('transferencia_nft', f.assinatura, [
        addrParam('from', a(0)),
        addrParam('to', a(1)),
        { nome: 'ids / amounts', tipo: 'uint256[]', valor: ids.map((x, i) => `#${x} ×${amounts[i]}`).join(', ') },
      ], ids.map((x, i) => ({ tipo: 'envio_nft' as const, colecao: to, de: a(0), para: a(1), id: x, quantia: amounts[i] ?? 0n })));
    }
    case 'permit2Approve': {
      const tok = a(0);
      const exp = n(3);
      expirada = exp !== 0n && passed(exp, nowS);
      if (expirada) notas.push(`a permissão ${NOTA_EXPIRADA}`);
      return ok('aprovacao_permit2', f.assinatura, [
        addrParam('token', tok),
        addrParam('spender', a(1)),
        { nome: 'amount', tipo: 'uint160', valor: showAmount(n(2), unitOf(world, tok), { permit2: true }) },
        { nome: 'expiration', tipo: 'uint48', valor: showExpiration(exp, expirada) },
      ], [{ tipo: 'permissao', token: tok, gastador: a(1), quantia: n(2), modo: 'definir', via: 'permit2', dono: W, expiracao: exp, expirado: expirada }]);
    }
    case 'mintQuota':
      return ok(
        'emissao_cota',
        f.assinatura,
        [{ nome: 'amount', tipo: 'uint256', valor: showAmount(n(0), unit) }],
        [{ tipo: 'emissao', token: to, para: W, quantia: n(0) }],
      );
  }
}

// --- Off-chain EIP-712 signatures ----------------------------------------------------------

function invalid(pt: string, campo: string, oque: string): never {
  throw new TxInputError(`assinatura ${pt} inválida: o campo "${campo}" ${oque}`);
}

function reqObject(v: unknown, pt: string, campo: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) invalid(pt, campo, 'deve ser um objeto');
  return v as Record<string, unknown>;
}

function reqAddress(obj: Record<string, unknown>, campo: string, pt: string): string {
  const v = obj[campo];
  if (typeof v !== 'string' || checkAddress(v) !== 'ok') invalid(pt, campo, 'ausente ou não é um endereço válido');
  return lc(v);
}

/** uint from JSON: bigint, safe non-negative integer, or decimal/hex string; must fit in `bits`. */
export function parseUint(v: unknown, bits = 256): bigint | null {
  let x: bigint;
  if (typeof v === 'bigint') x = v;
  else if (typeof v === 'number') {
    if (!Number.isSafeInteger(v)) return null;
    x = BigInt(v);
  } else if (typeof v === 'string' && /^(0x[0-9a-fA-F]{1,64}|\d{1,78})$/.test(v)) x = BigInt(v);
  else return null;
  return x >= 0n && x < 2n ** BigInt(bits) ? x : null;
}

function reqUint(obj: Record<string, unknown>, campo: string, pt: string, bits = 256): bigint {
  const x = parseUint(obj[campo], bits);
  if (x === null) invalid(pt, campo, `ausente ou não é um número inteiro de ${bits} bits`);
  return x;
}

function reqList(v: unknown, pt: string, campo: string): unknown[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > 50) invalid(pt, campo, 'deve ser uma lista com 1 a 50 itens');
  return v;
}

function sameFields(declared: readonly { name: string; type: string }[] | undefined, expected: StructFields): boolean {
  return !!declared && declared.length === expected.length && declared.every((f, i) => f.name === expected[i]?.[0] && f.type === expected[i]?.[1]);
}

/**
 * The declared struct must be exactly the standard one (names, types, order), or the display could
 * show fields that are not what the wallet actually hashes and signs.
 */
function matchSchema(td: TypedDataInput): TypedSchema | null {
  for (const s of TYPED_SCHEMAS[td.primaryType] ?? []) {
    const declared = td.types[td.primaryType];
    if (!declared) continue;
    let main = declared;
    if (s.witness) {
      const last = declared[declared.length - 1];
      if (declared.length !== s.fields.length + 1 || !last || !Object.hasOwn(td.types, last.type)) continue;
      main = declared.slice(0, -1);
    }
    if (!sameFields(main, s.fields)) continue;
    if (Object.entries(s.sub).every(([name, fields]) => sameFields(td.types[name], fields))) return s;
  }
  return null;
}

export function decodeTypedData(input: Extract<TxInput, { modo: 'assinatura' }>, world: World, now: Date): Decoded {
  const td = input.typedData;
  const pt = td.primaryType;
  const msg = td.message;
  const W = world.carteira.endereco;
  const nowS = nowSeconds(now);
  const base = baseDecoded('assinatura');
  const notas = base.notas;

  const vcRaw = td.domain.verifyingContract;
  let contrato: string | null = null;
  if (vcRaw !== undefined) {
    if (typeof vcRaw !== 'string' || checkAddress(vcRaw) !== 'ok') invalid(pt, 'domain.verifyingContract', 'não é um endereço válido');
    contrato = lc(vcRaw);
  }
  if (td.domain.chainId === undefined) {
    base.semChainId = true;
    notas.push(NOTA_SEM_CHAIN_ID);
  } else {
    const chainId = parseUint(td.domain.chainId, 256);
    if (chainId === null) invalid(pt, 'domain.chainId', 'não é um número válido');
    if (chainId !== BigInt(world.chainId)) {
      base.outraRede = true;
      notas.push(
        world.fonte === 'rede'
          ? `assinatura para outra rede (chainId ${chainId}); a análise consultou a rede ${world.rede} (chainId ${world.chainId})`
          : `assinatura para outra rede (chainId ${chainId}); esta demonstração só simula a rede de teste ${world.rede}`,
      );
    }
  }

  const addrParam = (nome: string, v: string): Param => ({ nome, tipo: 'address', valor: checksum(v) });
  const ownerNote = (dono: string) => {
    if (dono !== W) notas.push(`a assinatura é da carteira ${checksum(dono)}, não da ${world.fonte === 'rede' ? 'carteira analisada' : 'sua carteira de teste'}`);
  };
  const expiredNote = () => {
    const nota = `a assinatura ${NOTA_EXPIRADA}`;
    if (!notas.includes(nota)) notas.push(nota);
  };
  const result = (kind: TxKind, funcao: string, parametros: Param[], efeitos: Effect[], expirada: boolean): Decoded => ({
    ...base,
    contrato,
    kind,
    funcao,
    parametros,
    efeitos,
    entendida: true,
    expirada,
  });

  const unknownType = (motivo: string): Decoded => ({ ...base, contrato, kind: 'desconhecida', funcao: null, parametros: [], efeitos: [], entendida: false, motivoDesconhecida: motivo });

  if (!TYPED_SCHEMAS[pt]) return unknownType(`tipo de assinatura desconhecido ("${pt.slice(0, 64)}"): ${UNDECODABLE}`);
  const schema = matchSchema(td);
  if (!schema) {
    notas.push(`${NOTA_ESTRUTURA}: os campos de "${pt.slice(0, 64)}" não são os do padrão`);
    return unknownType(`assinatura "${pt.slice(0, 64)}" com ${NOTA_ESTRUTURA}: ${UNDECODABLE}`);
  }

  switch (schema.variante) {
    case 'dai': {
      if (!contrato) invalid(pt, 'domain.verifyingContract', 'é obrigatório (é o token da permissão)');
      const dono = reqAddress(msg, 'holder', pt);
      const gastador = reqAddress(msg, 'spender', pt);
      if (typeof msg.allowed !== 'boolean') invalid(pt, 'allowed', 'deve ser true ou false');
      const expiry = reqUint(msg, 'expiry', pt);
      // DAI: expiry 0 means "no expiry".
      const expirada = expiry !== 0n && passed(expiry, nowS);
      ownerNote(dono);
      if (expirada) expiredNote();
      return result(
        'permit',
        'Permit(address holder, address spender, uint256 nonce, uint256 expiry, bool allowed) — assinatura EIP-712',
        [
          addrParam('holder', dono),
          addrParam('spender', gastador),
          { nome: 'allowed', tipo: 'bool', valor: msg.allowed ? 'true (acesso total)' : 'false (revoga)' },
          { nome: 'expiry', tipo: 'uint256', valor: expiry === 0n ? 'sem prazo' : showDeadline(expiry, expirada) },
        ],
        [{ tipo: 'permissao', token: contrato, gastador, quantia: msg.allowed ? MAX_UINT256 : 0n, modo: 'definir', via: 'permit', dono, expirado: expirada }],
        expirada,
      );
    }
    case 'eip2612': {
      if (!contrato) invalid(pt, 'domain.verifyingContract', 'é obrigatório (é o token da permissão)');
      const dono = reqAddress(msg, 'owner', pt);
      const gastador = reqAddress(msg, 'spender', pt);
      const value = reqUint(msg, 'value', pt);
      const deadline = reqUint(msg, 'deadline', pt);
      const expirada = passed(deadline, nowS);
      ownerNote(dono);
      if (expirada) expiredNote();
      return result(
        'permit',
        'Permit(address owner, address spender, uint256 value, uint256 nonce, uint256 deadline) — assinatura EIP-712 (EIP-2612)',
        [
          addrParam('owner', dono),
          addrParam('spender', gastador),
          { nome: 'value', tipo: 'uint256', valor: showAmount(value, unitOf(world, contrato)) },
          { nome: 'deadline', tipo: 'uint256', valor: showDeadline(deadline, expirada) },
        ],
        [{ tipo: 'permissao', token: contrato, gastador, quantia: value, modo: 'definir', via: 'permit', dono, expirado: expirada }],
        expirada,
      );
    }
    case 'permitSingle':
    case 'permitBatch': {
      const gastador = reqAddress(msg, 'spender', pt);
      const sigDeadline = reqUint(msg, 'sigDeadline', pt);
      const sigExpired = passed(sigDeadline, nowS);
      const rawDetails = schema.variante === 'permitSingle' ? [reqObject(msg.details, pt, 'details')] : reqList(msg.details, pt, 'details');
      const parametros: Param[] = [addrParam('spender', gastador)];
      const efeitos: Effect[] = [];
      let anyExpired = sigExpired;
      rawDetails.forEach((d, i) => {
        const det = reqObject(d, pt, 'details');
        const token = reqAddress(det, 'token', pt);
        const amount = reqUint(det, 'amount', pt, 160);
        const expiration = reqUint(det, 'expiration', pt, 48);
        const expired = sigExpired || (expiration !== 0n && passed(expiration, nowS));
        anyExpired ||= expired;
        const suffix = schema.variante === 'permitBatch' ? `[${i}]` : '';
        parametros.push(
          addrParam(`details${suffix}.token`, token),
          { nome: `details${suffix}.amount`, tipo: 'uint160', valor: showAmount(amount, unitOf(world, token), { permit2: true }) },
          { nome: `details${suffix}.expiration`, tipo: 'uint48', valor: showExpiration(expiration, expiration !== 0n && passed(expiration, nowS)) },
        );
        efeitos.push({ tipo: 'permissao', token, gastador, quantia: amount, modo: 'definir', via: 'permit2', dono: W, expiracao: expiration, expirado: expired });
      });
      parametros.push({ nome: 'sigDeadline', tipo: 'uint256', valor: showDeadline(sigDeadline, sigExpired) });
      if (anyExpired) expiredNote();
      if (contrato && world.tokens.get(contrato)?.tipo !== 'permit2') {
        notas.push(`${pt} costuma ser assinado para o contrato Permit2, mas aqui o contrato é ${checksum(contrato)}`);
      }
      return result('permit2_assinatura', `${pt}(...) — assinatura EIP-712 do Permit2`, parametros, efeitos, anyExpired);
    }
    case 'transfer':
    case 'batchTransfer': {
      // SignatureTransfer: the spender may pull the permitted amount once, to any recipient it chooses.
      const gastador = reqAddress(msg, 'spender', pt);
      const deadline = reqUint(msg, 'deadline', pt);
      const expirada = passed(deadline, nowS);
      const rawPermitted = schema.variante === 'transfer' ? [reqObject(msg.permitted, pt, 'permitted')] : reqList(msg.permitted, pt, 'permitted');
      const parametros: Param[] = [addrParam('spender', gastador)];
      const efeitos: Effect[] = [];
      rawPermitted.forEach((p, i) => {
        const perm = reqObject(p, pt, 'permitted');
        const token = reqAddress(perm, 'token', pt);
        const amount = reqUint(perm, 'amount', pt);
        const suffix = schema.variante === 'batchTransfer' ? `[${i}]` : '';
        parametros.push(
          addrParam(`permitted${suffix}.token`, token),
          { nome: `permitted${suffix}.amount`, tipo: 'uint256', valor: showAmount(amount, unitOf(world, token)) },
        );
        efeitos.push({ tipo: 'saque_assinado', token, gastador, quantia: amount, dono: W, expirado: expirada });
      });
      parametros.push({ nome: 'deadline', tipo: 'uint256', valor: showDeadline(deadline, expirada) });
      if (schema.witness) parametros.push({ nome: 'witness', tipo: td.types[pt]?.at(-1)?.type ?? 'struct', valor: 'dados extras definidos pelo app' });
      if (expirada) expiredNote();
      if (contrato && world.tokens.get(contrato)?.tipo !== 'permit2') {
        notas.push(`${pt} costuma ser assinado para o contrato Permit2, mas aqui o contrato é ${checksum(contrato)}`);
      }
      return result('permit2_transferencia', `${pt}(...) — assinatura EIP-712 do Permit2 (transferência direta)`, parametros, efeitos, expirada);
    }
  }
}

export function decodeTransaction(input: TxInput, world: World, now: Date): Decoded {
  return input.modo === 'chamada' ? decodeCall(input, world, now) : decodeTypedData(input, world, now);
}
