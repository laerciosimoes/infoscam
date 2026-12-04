import { encodeFunctionData, getAddress, parseAbi, parseUnits } from 'viem';
import { describe, expect, it } from 'vitest';
import { linaTransacao } from '../src/lina/templates';
import { FUNCTIONS } from '../src/wallet/abis';
import { assessTransaction, MOTIVO_CONTRATO_OFICIAL, publicTxAssessment, type TxAssessment } from '../src/wallet/assess';
import { NOTA_ESTRUTURA, NOTA_EXPIRADA, NOTA_SEM_CHAIN_ID, NOTA_TOKEN_DESCONHECIDO, TxInputError } from '../src/wallet/decode';
import { checkAddress, formatAmount, formatDate, isForever, isUnlimited, MAX_UINT160, MAX_UINT256, ptBrNumber, shortAddress, UNLIMITED_THRESHOLD } from '../src/wallet/format';
import { MSG_BODY_TOO_LARGE, parseTxRequest } from '../src/wallet/request';
import { loadWorld, walletView } from '../src/wallet/world';
import { loadSigned, NOW } from './helpers';

export const ADDR = {
  W: '0x4108c12ef23bc03944598f317b71d3d6c65c7f70',
  AURX: '0xc7d81f45db45ff1d48152320809bf3cedf2f58cb',
  USDC: '0x469a7d5391657e17116d9e54b680848b1334a0fc',
  ARTE: '0x935435936ee44dbcad607ed6a7e094affc882e16',
  PERMIT2: '0x000000000022d473030f116ddee9f6b43ac78ba3',
  RESGATES: '0xab481ed7f58cb4f21d93299c771fd4056e4bfd20',
  TESOURARIA: '0xe4b5a0590002bc1c9d0e5f4fd98749ffd51d5451',
  SPENDER: '0x9f3ad0ae3eb64b4500e1a436d7dfcb4cb07230c1',
  BAD_OP: '0xbad0822038f0e781b233d65bb740a24de781ca42',
  UNKNOWN: '0x12342ede66c3c7ecc043d9606899b10b5f3db6b9',
  OLD: '0x2ede66c3c7ecc043d9606899b10b5f3db6b9c810',
} as const;

const abi = parseAbi([
  'function transfer(address to, uint256 amount)',
  'function transferFrom(address from, address to, uint256 amount)',
  'function approve(address spender, uint256 amount)',
  'function increaseAllowance(address spender, uint256 addedValue)',
  'function setApprovalForAll(address operator, bool approved)',
  'function safeTransferFrom(address from, address to, uint256 tokenId)',
  'function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)',
  'function mintQuota(uint256 amount)',
]);
const permit2Abi = parseAbi(['function approve(address token, address spender, uint160 amount, uint48 expiration)']);

const usdc = (n: string) => parseUnits(n, 6);
const aurx = (n: string) => parseUnits(n, 18);

function run(body: unknown, signed = loadSigned()): TxAssessment {
  const p = parseTxRequest(JSON.stringify(body));
  if (!p.ok) throw new Error(`unexpected 400: ${p.erro}`);
  return assessTransaction(p.input, signed, NOW);
}

function call(para: string, data: `0x${string}`, valor?: string) {
  return run(valor === undefined ? { rede: 'sepolia', para, data } : { rede: 'sepolia', para, data, valor });
}

const permitTyped = (spender: string, value: string, token: string = ADDR.USDC) => ({
  domain: { name: 'USDC de teste', version: '1', chainId: 11155111, verifyingContract: token },
  types: {
    EIP712Domain: [
      { name: 'name', type: 'string' },
      { name: 'version', type: 'string' },
      { name: 'chainId', type: 'uint256' },
      { name: 'verifyingContract', type: 'address' },
    ],
    Permit: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'nonce', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
    ],
  },
  primaryType: 'Permit',
  message: { owner: ADDR.W as string, spender, value, nonce: '0', deadline: '1893456000' },
});

const permitSingleTyped = (spender: string, amount: string, expiration: string) => ({
  domain: { name: 'Permit2', chainId: 11155111, verifyingContract: ADDR.PERMIT2 },
  types: {
    PermitSingle: [
      { name: 'details', type: 'PermitDetails' },
      { name: 'spender', type: 'address' },
      { name: 'sigDeadline', type: 'uint256' },
    ],
    PermitDetails: [
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint160' },
      { name: 'expiration', type: 'uint48' },
      { name: 'nonce', type: 'uint48' },
    ],
  },
  primaryType: 'PermitSingle',
  message: { details: { token: ADDR.USDC, amount, expiration, nonce: '0' }, spender, sigDeadline: '1893456000' },
});

describe('selectors', () => {
  it('match the well-known 4-byte selectors', () => {
    expect(FUNCTIONS.transfer.selector).toBe('0xa9059cbb');
    expect(FUNCTIONS.transferFrom.selector).toBe('0x23b872dd');
    expect(FUNCTIONS.approve.selector).toBe('0x095ea7b3');
    expect(FUNCTIONS.increaseAllowance.selector).toBe('0x39509351');
    expect(FUNCTIONS.setApprovalForAll.selector).toBe('0xa22cb465');
    expect(FUNCTIONS.safeTransferFrom721.selector).toBe('0x42842e0e');
    expect(FUNCTIONS.safeTransferFrom721Data.selector).toBe('0xb88d4fde');
    expect(FUNCTIONS.safeTransferFrom1155.selector).toBe('0xf242432a');
    expect(FUNCTIONS.permit2Approve.selector).toBe('0x87517c45');
  });
});

describe('I/O matrix', () => {
  it('official purchase: AURX transfer to Resgates Aurora → baixo, AURX −100', () => {
    const r = call(ADDR.AURX, encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.RESGATES, aurx('100')] }));
    expect(r.funcao).toBe('transfer(address to, uint256 amount)');
    expect(r.contrato).toEqual({ endereco: getAddress(ADDR.AURX), nome: 'Token AURX (teste)', oficial: true });
    expect(r.parametros).toContainEqual({ nome: 'amount', tipo: 'uint256', valor: '100 AURX' });
    expect(r.efeitos).toEqual([{ ativo: 'AURX', antes: '300 AURX', depois: '200 AURX', tipo: 'saldo' }]);
    expect(r.risco).toBe('baixo');
    expect(r.motivos.some((m) => m.startsWith(MOTIVO_CONTRATO_OFICIAL))).toBe(true);
    expect(r.lina).toContain('Resgates Aurora');
  });

  it('unlimited approve to an unknown spender → perigo (Regra 2), allowance 0 → ilimitado', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, MAX_UINT256] }));
    expect(r.funcao).toBe('approve(address spender, uint256 amount)');
    expect(r.parametros).toContainEqual({ nome: 'amount', tipo: 'uint256', valor: 'ilimitado (MAX_UINT256)' });
    expect(r.efeitos).toEqual([{ ativo: 'USDC → 0x9f3a…30c1', antes: 'nenhuma', depois: 'ilimitado', tipo: 'permissao' }]);
    expect(r.risco).toBe('perigo');
    expect(r.lina).toContain('acesso a TODO o seu saldo de USDC');
    expect(r.lina).toContain('até ser revogada');
    expect(r.lina).toContain('A Aurora Investimentos nunca pede isso');
    expect(r.lina.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(2);
  });

  it('bounded approve to an official address → never perigo', () => {
    const r = call(ADDR.AURX, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.RESGATES, aurx('50')] }));
    expect(r.risco).not.toBe('perigo');
    expect(r.risco).toBe('baixo');
    expect(r.efeitos[0]).toMatchObject({ antes: 'nenhuma', depois: '50 AURX', tipo: 'permissao' });
  });

  it('NFT operator for an unknown address → perigo, all items become movable', () => {
    const r = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'setApprovalForAll', args: [ADDR.BAD_OP, true] }));
    expect(r.risco).toBe('perigo');
    expect(r.efeitos).toEqual([
      { ativo: 'Coleção Arte Digital (teste): operador 0xbad0…ca42', antes: 'sem acesso', depois: 'pode mover TODOS os seus 3 itens', tipo: 'operador' },
    ]);
    expect(r.lina).toContain('mover TODOS os seus 3 itens da Coleção Arte Digital (teste), até você revogar');
  });

  it('revoke: approve(x, 0) and setApprovalForAll(x, false) → baixo, shown as removing permission', () => {
    const a = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.OLD, 0n] }));
    expect(a.risco).toBe('baixo');
    expect(a.efeitos[0]).toMatchObject({ antes: '200 USDC', depois: 'nenhuma' });
    expect(a.motivos[0]).toContain('remove a permissão');
    expect(a.lina).toContain('remove a permissão');

    const b = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'setApprovalForAll', args: [ADDR.OLD, false] }));
    expect(b.risco).toBe('baixo');
    expect(b.efeitos[0]).toMatchObject({ antes: 'pode mover TODOS os seus 3 itens', depois: 'sem acesso', tipo: 'operador' });
  });

  it('transfer to an unknown address → atencao, USDC −500', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.UNKNOWN, usdc('500')] }));
    expect(r.risco).toBe('atencao');
    expect(r.efeitos).toEqual([{ ativo: 'USDC', antes: '1.250 USDC', depois: '750 USDC', tipo: 'saldo' }]);
    expect(r.lina).toContain('500 USDC');
    expect(r.lina).toContain('0x1234…b6b9');
  });

  it('EIP-2612 permit for an unknown spender with MAX value → perigo, off-chain warning', () => {
    const r = run({ typedData: permitTyped(ADDR.SPENDER, MAX_UINT256.toString()) });
    expect(r.tipo).toBe('assinatura');
    expect(r.kind).toBe('permit');
    expect(r.risco).toBe('perigo');
    expect(r.motivos.some((m) => m.includes('assinatura fora da rede, sem taxa e sem aviso'))).toBe(true);
    expect(r.efeitos[0]).toMatchObject({ antes: 'nenhuma', depois: 'ilimitado', tipo: 'permissao' });
    expect(r.lina).toContain('esta assinatura, que não custa taxa nem aparece como transação, daria a 0x9f3a…30c1 acesso a TODO o seu saldo de USDC');
  });

  it('invalid typed data → 400', () => {
    const missing = permitTyped(ADDR.SPENDER, '1');
    delete (missing.message as Record<string, unknown>).spender;
    const p = parseTxRequest(JSON.stringify({ typedData: missing }));
    // Shape is valid EIP-712 for viem (missing values are not checked), so the Permit parser rejects it.
    expect(p.ok).toBe(true);
    if (p.ok) expect(() => assessTransaction(p.input, loadSigned(), NOW)).toThrow(TxInputError);

    expect(parseTxRequest(JSON.stringify({ typedData: { primaryType: 'Permit' } })).ok).toBe(false);
    expect(parseTxRequest(JSON.stringify({ typedData: '{not json' })).ok).toBe(false);
    const badType = permitTyped(ADDR.SPENDER, '1');
    badType.types.Permit[0]!.type = 'adress';
    expect(parseTxRequest(JSON.stringify({ typedData: badType })).ok).toBe(false);
    const noPrimary = { ...permitTyped(ADDR.SPENDER, '1'), primaryType: 'Nada' };
    expect(parseTxRequest(JSON.stringify({ typedData: noPrimary })).ok).toBe(false);
  });

  it('native value to an unknown EOA with empty data → atencao, ETH −value', () => {
    const r = call(ADDR.UNKNOWN, '0x', parseUnits('0.1', 18).toString());
    expect(r.kind).toBe('transferencia_nativa');
    expect(r.risco).toBe('atencao');
    expect(r.efeitos).toEqual([{ ativo: 'ETH', antes: '0,5 ETH', depois: '0,4 ETH', tipo: 'saldo' }]);
  });

  it('unknown selector → atencao with "função desconhecida"', () => {
    const r = call(ADDR.AURX, '0xdeadbeef000000000000000000000000000000000000000000000000000000000000002a');
    expect(r.kind).toBe('desconhecida');
    expect(r.risco).toBe('atencao');
    expect(r.motivos.some((m) => m.includes('função desconhecida'))).toBe(true);
    expect(r.lina).toContain('Não foi possível entender');
  });

  it('undecodable data (known selector, truncated args; too short) → at least atencao, never baixo', () => {
    const truncated = encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, 1n] }).slice(0, 40) as `0x${string}`;
    expect(call(ADDR.USDC, truncated).risco).toBe('atencao');
    expect(call(ADDR.USDC, '0x1234').risco).toBe('atencao');
    expect(call(ADDR.USDC, '0x1234').motivos.join(' ')).toContain('não foi possível entender esta transação');
  });

  it('malformed input → 400 with a Portuguese message', () => {
    const bad = (body: unknown) => {
      const p = parseTxRequest(JSON.stringify(body));
      expect(p.ok).toBe(false);
      return p.ok ? '' : p.erro;
    };
    expect(bad({ para: ADDR.USDC, data: '0xzz' })).toContain('hexadecimal');
    expect(bad({ para: ADDR.USDC, data: '0xabc' })).toContain('número par de dígitos');
    expect(bad({ para: '0x1234', data: '0x' })).toContain('40 dígitos');
    expect(bad({ para: ADDR.USDC, data: `0x${'ab'.repeat(10_001)}` })).toContain('20000');
    expect(bad({ para: ADDR.USDC, data: '0x', valor: '-1' })).toContain('valor');
    expect(bad({ para: ADDR.USDC, data: '0x', rede: 'mainnet' })).toContain('sepolia');
    expect(parseTxRequest('not json').ok).toBe(false);
    expect(parseTxRequest('[]').ok).toBe(false);
  });

  it('exceeds balance → simulation flags "saldo insuficiente; a transação falharia"', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.RESGATES, usdc('5000')] }));
    expect(r.falharia).toBe(true);
    expect(r.motivos).toContain('saldo insuficiente; a transação falharia');
    expect(r.efeitos[0]).toMatchObject({ antes: '1.250 USDC', depois: '1.250 USDC' });
    expect(r.lina).toContain('falharia');
  });
});

describe('Regra 2 and other approvals', () => {
  it('approve ≥ balance (but not unlimited) to an unknown spender → perigo', () => {
    expect(call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, usdc('1250')] })).risco).toBe('perigo');
    const below = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, usdc('1249.999999')] }));
    expect(below.risco).toBe('atencao');
  });

  it('increaseAllowance counts the resulting allowance', () => {
    // existing 200 USDC to OLD + 1050 = 1250 (= balance) → perigo
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'increaseAllowance', args: [ADDR.OLD, usdc('1050')] }));
    expect(r.risco).toBe('perigo');
    expect(r.efeitos[0]).toMatchObject({ antes: '200 USDC', depois: '1.250 USDC' });
    expect(call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'increaseAllowance', args: [ADDR.OLD, usdc('10')] })).risco).toBe('atencao');
  });

  it('unlimited approve to an official address → atencao, not perigo', () => {
    const r = call(ADDR.AURX, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.RESGATES, MAX_UINT256] }));
    expect(r.risco).toBe('atencao');
    expect(r.lina).toContain('consta no registro oficial');
  });

  it('Permit2 on-chain approve and PermitSingle signature for an unknown spender → perigo', () => {
    const data = encodeFunctionData({ abi: permit2Abi, functionName: 'approve', args: [ADDR.USDC, ADDR.SPENDER, MAX_UINT160, 2 ** 48 - 1] });
    const r = call(ADDR.PERMIT2, data);
    expect(r.kind).toBe('aprovacao_permit2');
    expect(r.risco).toBe('perigo');
    expect(r.efeitos[0]?.depois).toBe('ilimitado, sem prazo');

    const s = run({ typedData: permitSingleTyped(ADDR.SPENDER, MAX_UINT160.toString(), '1893456000') });
    expect(s.kind).toBe('permit2_assinatura');
    expect(s.risco).toBe('perigo');
    expect(s.lina).toContain('até 01/01/2030');
  });

  it('bounded permit to an official spender is not perigo', () => {
    const r = run({ typedData: permitTyped(ADDR.RESGATES, aurx('10').toString(), ADDR.AURX) });
    expect(r.risco).toBe('baixo');
  });

  it('typed data with an unknown primaryType → atencao', () => {
    const td = {
      domain: { name: 'X', chainId: 11155111 },
      types: { Login: [{ name: 'nonce', type: 'uint256' }] },
      primaryType: 'Login',
      message: { nonce: '1' },
    };
    const r = run({ typedData: td });
    expect(r.risco).toBe('atencao');
    expect(r.motivos.join(' ')).toContain('tipo de assinatura desconhecido');
  });

  it('typed data for another chain is flagged', () => {
    const td = permitTyped(ADDR.RESGATES, '1', ADDR.AURX);
    td.domain.chainId = 1;
    const r = run({ typedData: td });
    expect(r.risco).toBe('atencao');
    expect(r.motivos.join(' ')).toContain('outra rede');
  });

  it('known selector on an unknown contract → at least atencao', () => {
    const r = call(ADDR.UNKNOWN, encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.RESGATES, 1n] }));
    expect(r.risco).toBe('atencao');
    expect(r.contrato?.nome).toBe('contrato desconhecido');
  });

  it('NFT transfer of an owned item to an unknown address → atencao; not owned → falharia', () => {
    const ok = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'safeTransferFrom', args: [ADDR.W, ADDR.UNKNOWN, 12n] }));
    expect(ok.risco).toBe('atencao');
    expect(ok.efeitos[0]).toMatchObject({ antes: '3 itens (#7, #12, #31)', depois: '2 itens (#7, #31)' });
    const notOwned = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'transferFrom', args: [ADDR.W, ADDR.UNKNOWN, 99n] }));
    expect(notOwned.kind).toBe('transferencia_nft');
    expect(notOwned.falharia).toBe(true);
  });
});

describe('fail-closed registry', () => {
  it('untrusted registry → every counterparty unknown; official purchase is no longer baixo', () => {
    const signed = loadSigned();
    signed.payload.version = 999; // breaks the signature
    const r = run(
      { para: ADDR.AURX, data: encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.RESGATES, aurx('100')] }) },
      signed,
    );
    expect(r.contrato?.oficial).toBe(false);
    expect(r.risco).not.toBe('baixo');
    expect(r.registro.assinatura_valida).toBe(false);
    expect(r.lina).toContain('Não consegui confirmar o registro oficial');

    const approve = run({ para: ADDR.AURX, data: encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.RESGATES, MAX_UINT256] }) }, signed);
    expect(approve.risco).toBe('perigo');
  });
});

describe('addresses, amounts and output', () => {
  it('address comparison is case-insensitive (lowercase, uppercase and checksummed)', () => {
    const data = encodeFunctionData({ abi, functionName: 'transfer', args: [ADDR.RESGATES, aurx('1')] });
    for (const para of [ADDR.AURX, getAddress(ADDR.AURX), `0x${ADDR.AURX.slice(2).toUpperCase()}`]) {
      const r = call(para, data);
      expect(r.contrato?.oficial).toBe(true);
      expect(r.risco).toBe('baixo');
    }
  });

  it('rejects mixed-case addresses with a wrong checksum', () => {
    const good = getAddress(ADDR.AURX);
    const flipped = good.replace(/[a-f]/, (c) => c.toUpperCase());
    expect(checkAddress(good)).toBe('ok');
    expect(checkAddress(flipped)).toBe('checksum');
    const p = parseTxRequest(JSON.stringify({ para: flipped, data: '0x' }));
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.erro).toContain('checksum');
  });

  it('unlimited boundary: ≥ 2^255 or MAX_UINT256', () => {
    expect(isUnlimited(MAX_UINT256)).toBe(true);
    expect(isUnlimited(UNLIMITED_THRESHOLD)).toBe(true);
    expect(isUnlimited(UNLIMITED_THRESHOLD - 1n)).toBe(false);
    expect(isUnlimited(MAX_UINT160)).toBe(false);
    expect(isUnlimited(MAX_UINT160, { permit2: true })).toBe(true);
    expect(formatAmount(UNLIMITED_THRESHOLD, { simbolo: 'USDC', decimais: 6 })).toBe('ilimitado');
    expect(formatAmount(UNLIMITED_THRESHOLD - 1n, { simbolo: 'USDC', decimais: 6 })).not.toBe('ilimitado');
  });

  it('formats amounts with token decimals and pt-BR grouping', () => {
    expect(formatAmount(1_250_500_000n, { simbolo: 'USDC', decimais: 6 })).toBe('1.250,5 USDC');
    expect(formatAmount(1n, { simbolo: 'AURX', decimais: 18 })).toBe('0,000000000000000001 AURX');
    expect(formatAmount(aurx('1234567'), { simbolo: 'AURX', decimais: 18 })).toBe('1.234.567 AURX');
    expect(formatAmount(42n, null)).toBe('42 unidades');
    expect(ptBrNumber('1000000.25')).toBe('1.000.000,25');
    expect(shortAddress(getAddress(ADDR.SPENDER))).toBe('0x9f3a…30c1');
  });

  it('public response never contains a numeric score', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, MAX_UINT256] }));
    const pub = publicTxAssessment(r);
    expect('pontuacao' in pub).toBe(false);
    expect(JSON.stringify(pub)).not.toMatch(/pontuacao|score/);
  });

  it('wallet view shows the fixture balances', () => {
    const v = walletView(loadWorld());
    expect(v.endereco).toBe(getAddress(ADDR.W));
    expect(v.saldos.map((s) => s.valor)).toEqual(['0,5 ETH', '300 AURX', '1.250 USDC', '3 itens (#7, #12, #31)']);
  });

  it('linaTransacao stays within 1–2 sentences for every action', () => {
    const acoes = [
      { tipo: 'acesso_total', quem: '0x9f3a…30c1', ativo: 'USDC', prazo: 'até ser revogada' },
      { tipo: 'acesso_total_oficial', quem: 'Resgates Aurora', ativo: 'AURX' },
      { tipo: 'operador', quem: '0xbad0…ca42', colecao: 'Coleção X', itens: 3 },
      { tipo: 'operador_oficial', quem: 'Resgates Aurora', colecao: 'Coleção X' },
      { tipo: 'permissao', quem: 'x', quantia: '5 USDC', oficial: false },
      { tipo: 'permissao', quem: 'x', quantia: '5 USDC', oficial: true },
      { tipo: 'envio', quem: 'x', quantia: '5 USDC', oficial: false },
      { tipo: 'envio', quem: 'x', quantia: '5 USDC', oficial: true },
      { tipo: 'revogacao', quem: 'x', ativo: 'USDC' },
      { tipo: 'desconhecida' },
      { tipo: 'nada' },
    ] as const;
    for (const acao of acoes) {
      for (const assinatura of [false, true]) {
        const s = linaTransacao({ risco: 'perigo', acao, assinatura, empresa: 'Aurora Investimentos' });
        // Sentence ends: ". " followed by an uppercase letter (abbreviations like "0x9f3a…" have no period).
        const sentences = s.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/);
        expect(sentences.length, s).toBeLessThanOrEqual(2);
      }
    }
  });
});

// --- Review fixes ----------------------------------------------------------------------------

const permitCallAbi = parseAbi(['function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)']);
const batch1155Abi = parseAbi(['function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)']);
const R32 = `0x${'11'.repeat(32)}` as const;

function expectBad(body: unknown): string {
  const p = parseTxRequest(JSON.stringify(body));
  if (!p.ok) return p.erro;
  try {
    assessTransaction(p.input, loadSigned(), NOW);
  } catch (e) {
    expect(e).toBeInstanceOf(TxInputError);
    return (e as Error).message;
  }
  throw new Error('expected a 400');
}

const transferTyped = (spender: string, amount: string, opts: { witness?: boolean; batch?: boolean } = {}) => {
  const pt = opts.batch ? (opts.witness ? 'PermitBatchWitnessTransferFrom' : 'PermitBatchTransferFrom') : opts.witness ? 'PermitWitnessTransferFrom' : 'PermitTransferFrom';
  const permittedType = opts.batch ? 'TokenPermissions[]' : 'TokenPermissions';
  const fields = [
    { name: 'permitted', type: permittedType },
    { name: 'spender', type: 'address' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
    ...(opts.witness ? [{ name: 'witness', type: 'Pedido' }] : []),
  ];
  const permitted = { token: ADDR.USDC, amount };
  return {
    domain: { name: 'Permit2', chainId: 11155111, verifyingContract: ADDR.PERMIT2 },
    types: {
      [pt]: fields,
      TokenPermissions: [{ name: 'token', type: 'address' }, { name: 'amount', type: 'uint256' }],
      ...(opts.witness ? { Pedido: [{ name: 'id', type: 'uint256' }] } : {}),
    },
    primaryType: pt,
    message: { permitted: opts.batch ? [permitted] : permitted, spender, nonce: '0', deadline: '1893456000', ...(opts.witness ? { witness: { id: '1' } } : {}) },
  };
};

const daiTyped = (spender: string, allowed: boolean, expiry = '0') => ({
  domain: { name: 'USDC de teste', version: '1', chainId: 11155111, verifyingContract: ADDR.USDC },
  types: {
    Permit: [
      { name: 'holder', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'nonce', type: 'uint256' },
      { name: 'expiry', type: 'uint256' },
      { name: 'allowed', type: 'bool' },
    ],
  },
  primaryType: 'Permit',
  message: { holder: ADDR.W, spender, nonce: '0', expiry, allowed },
});

const batchTyped = (details: { token: string; amount: string }[]) => ({
  domain: { name: 'Permit2', chainId: 11155111, verifyingContract: ADDR.PERMIT2 },
  types: {
    PermitBatch: [
      { name: 'details', type: 'PermitDetails[]' },
      { name: 'spender', type: 'address' },
      { name: 'sigDeadline', type: 'uint256' },
    ],
    PermitDetails: [
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint160' },
      { name: 'expiration', type: 'uint48' },
      { name: 'nonce', type: 'uint48' },
    ],
  },
  primaryType: 'PermitBatch',
  message: { details: details.map((d) => ({ ...d, expiration: '1893456000', nonce: '0' })), spender: ADDR.SPENDER, sigDeadline: '1893456000' },
});

describe('drainer payloads', () => {
  it.each([
    ['PermitTransferFrom', {}],
    ['PermitWitnessTransferFrom', { witness: true }],
    ['PermitBatchTransferFrom', { batch: true }],
    ['PermitBatchWitnessTransferFrom', { batch: true, witness: true }],
  ] as const)('%s for an unknown spender → perigo, even for a small amount', (_pt, opts) => {
    const r = run({ typedData: transferTyped(ADDR.SPENDER, usdc('5').toString(), opts) });
    expect(r.kind).toBe('permit2_transferencia');
    expect(r.risco).toBe('perigo');
    expect(r.efeitos[0]).toMatchObject({ ativo: 'USDC', antes: '1.250 USDC', depois: '1.245 USDC', tipo: 'saldo' });
    expect(r.lina).toContain('tirasse de uma vez até 5 USDC');
  });

  it('PermitTransferFrom with MAX amount empties the balance', () => {
    const r = run({ typedData: transferTyped(ADDR.SPENDER, MAX_UINT256.toString()) });
    expect(r.efeitos[0]?.depois).toBe('0 USDC');
    expect(r.lina).toContain('todo o seu saldo de USDC');
  });

  it('on-chain EIP-2612 permit follows Regra 2 like approve', () => {
    const bad = call(ADDR.USDC, encodeFunctionData({ abi: permitCallAbi, functionName: 'permit', args: [ADDR.W, ADDR.SPENDER, MAX_UINT256, 1893456000n, 27, R32, R32] }));
    expect(bad.kind).toBe('permit');
    expect(bad.risco).toBe('perigo');
    expect(bad.efeitos[0]).toMatchObject({ antes: 'nenhuma', depois: 'ilimitado' });
    const ok = call(ADDR.AURX, encodeFunctionData({ abi: permitCallAbi, functionName: 'permit', args: [ADDR.W, ADDR.RESGATES, aurx('10'), 1893456000n, 27, R32, R32] }));
    expect(ok.risco).toBe('baixo');
  });

  it('ERC-1155 safeBatchTransferFrom is decoded per item', () => {
    const r = call(ADDR.ARTE, encodeFunctionData({ abi: batch1155Abi, functionName: 'safeBatchTransferFrom', args: [ADDR.W, ADDR.UNKNOWN, [7n, 12n], [1n, 1n], '0x'] }));
    expect(r.kind).toBe('transferencia_nft');
    expect(r.risco).toBe('atencao');
    expect(r.efeitos[0]).toMatchObject({ antes: '3 itens (#7, #12, #31)', depois: '1 item (#31)' });
  });

  it('typed data with a non-standard struct → desconhecida (atenção)', () => {
    const extra = permitTyped(ADDR.SPENDER, '1');
    extra.types.Permit.push({ name: 'bonus', type: 'uint256' });
    const renamed = permitTyped(ADDR.SPENDER, '1');
    renamed.types.Permit[2] = { name: 'valor', type: 'uint256' };
    const retyped = permitTyped(ADDR.SPENDER, '1');
    retyped.types.Permit[2] = { name: 'value', type: 'uint128' };
    for (const td of [extra, renamed, retyped]) {
      const r = run({ typedData: td });
      expect(r.kind).toBe('desconhecida');
      expect(r.risco).toBe('atencao');
      expect(r.motivos.join(' ')).toContain(NOTA_ESTRUTURA);
      expect(r.efeitos).toEqual([]);
    }
  });
});

describe('review fixes', () => {
  it('approve(x, 1) on an unknown token → atenção, not perigo, with the NFT ambiguity note', () => {
    const r = call(ADDR.UNKNOWN, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, 1n] }));
    expect(r.risco).toBe('atencao');
    expect(r.motivos).toContain(NOTA_TOKEN_DESCONHECIDO);
    expect(r.motivos.join(' ')).not.toContain('todo o seu saldo');
    // unlimited still triggers Regra 2
    expect(call(ADDR.UNKNOWN, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.SPENDER, MAX_UINT256] })).risco).toBe('perigo');
  });

  it('increaseAllowance(x, 0) does not change the permission and is not a revocation', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'increaseAllowance', args: [ADDR.OLD, 0n] }));
    expect(r.risco).toBe('baixo');
    expect(r.motivos.join(' ')).toContain('não altera a permissão');
    expect(r.motivos.join(' ')).not.toContain('remove');
    expect(r.lina).not.toContain('remove');
    expect(r.efeitos[0]).toMatchObject({ antes: '200 USDC', depois: '200 USDC' });
  });

  it('transferFrom of another wallet to an official address is never reassuring', () => {
    const r = call(ADDR.USDC, encodeFunctionData({ abi, functionName: 'transferFrom', args: [ADDR.UNKNOWN, ADDR.RESGATES, usdc('10')] }));
    expect(r.risco).toBe('atencao');
    expect(r.efeitos).toEqual([]);
    expect(r.lina).toContain('o saldo da sua carteira não muda');
    expect(r.lina).not.toContain('Confira se é o valor');
  });

  it('permit signed by another wallet: neutral judgement, note, no rows', () => {
    const foreign = (value: string) => {
      const td = permitTyped(ADDR.SPENDER, value);
      td.message.owner = ADDR.UNKNOWN;
      return run({ typedData: td });
    };
    const big = foreign(usdc('5000').toString());
    expect(big.risco).toBe('atencao');
    expect(big.efeitos).toEqual([]);
    expect(big.motivos.join(' ')).toContain('não da sua carteira de teste');
    expect(big.motivos.join(' ')).not.toContain('todo o seu saldo');
    const unlimited = foreign(MAX_UINT256.toString());
    expect(unlimited.risco).toBe('perigo');
    expect(unlimited.lina).toContain('da carteira 0x1234…b6b9');
    expect(unlimited.lina).not.toContain('seu saldo');
  });

  it('far-future timestamps are "sem prazo", never "data inválida" (incl. DAI expiry)', () => {
    expect(formatDate(9_000_000_000_000n)).toBe('sem prazo');
    expect(isForever(9_000_000_000_000n)).toBe(true);
    expect(formatDate(1_893_456_000n)).toBe('01/01/2030');
    const r = run({ typedData: daiTyped(ADDR.RESGATES, true, '9000000000000') });
    expect(JSON.stringify(r)).not.toContain('data inválida');
    expect(r.parametros.find((p) => p.nome === 'expiry')?.valor).toBe('sem prazo de vencimento (vale até ser revogada)');
  });

  it('expired deadline: note, permission not shown as granted', () => {
    const td = permitTyped(ADDR.SPENDER, MAX_UINT256.toString());
    td.message.deadline = '1700000000';
    const r = run({ typedData: td });
    expect(r.motivos.join(' ')).toContain(NOTA_EXPIRADA);
    expect(r.efeitos[0]).toMatchObject({ antes: 'nenhuma', depois: 'nenhuma' });
    expect(r.risco).toBe('atencao');
    expect(r.lina).toContain('já expirou');
    const p2 = run({ typedData: permitSingleTyped(ADDR.SPENDER, MAX_UINT160.toString(), '1700000000') });
    expect(p2.efeitos[0]?.depois).toBe('nenhuma');
    expect(p2.motivos.join(' ')).toContain(NOTA_EXPIRADA);
  });

  it('typed data without chainId → at least atenção, "vale em qualquer rede"; Lina is cautionary', () => {
    const td = permitTyped(ADDR.RESGATES, aurx('10').toString(), ADDR.AURX);
    delete (td.domain as Record<string, unknown>).chainId;
    const r = run({ typedData: td });
    expect(r.risco).toBe('atencao');
    expect(r.motivos).toContain(NOTA_SEM_CHAIN_ID);
    expect(r.lina).toContain('mas há sinais que pedem cuidado');
    expect(r.lina).not.toContain('Confira se é o valor');
  });

  it('Lina is cautionary when an official recipient sits on an unknown contract', () => {
    const r = call(ADDR.UNKNOWN, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.RESGATES, 1n] }));
    expect(r.risco).toBe('atencao');
    expect(r.lina).toContain('consta no registro oficial, use até 1 unidade da sua carteira, mas há sinais que pedem cuidado: o contrato chamado não consta no registro oficial');
  });

  it('DAI-style permit: allowed true to unknown → perigo; false → baixo revocation', () => {
    const t = run({ typedData: daiTyped(ADDR.SPENDER, true) });
    expect(t.risco).toBe('perigo');
    expect(t.efeitos[0]?.depois).toBe('ilimitado');
    const f = run({ typedData: daiTyped(ADDR.OLD, false) });
    expect(f.risco).toBe('baixo');
    expect(f.lina).toContain('remove a permissão');
  });

  it('PermitBatch: unlimited second item → perigo and Lina talks about it; 0 or > 50 items → 400', () => {
    const r = run({ typedData: batchTyped([{ token: ADDR.USDC, amount: usdc('10').toString() }, { token: ADDR.AURX, amount: MAX_UINT160.toString() }]) });
    expect(r.risco).toBe('perigo');
    expect(r.lina).toContain('TODO o seu saldo de AURX');
    expect(expectBad({ typedData: batchTyped([]) })).toContain('1 a 50');
    expect(expectBad({ typedData: batchTyped(Array.from({ length: 51 }, () => ({ token: ADDR.USDC, amount: '1' }))) })).toContain('1 a 50');
  });

  it('single-NFT approve: unknown → atenção; 0x0 → baixo revocation; unowned → falharia', () => {
    const r = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.UNKNOWN, 12n] }));
    expect(r.kind).toBe('aprovacao_nft');
    expect(r.risco).toBe('atencao');
    expect(r.efeitos[0]).toMatchObject({ antes: 'sem acesso', depois: 'pode mover este item', tipo: 'permissao' });
    const zero = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'approve', args: ['0x0000000000000000000000000000000000000000', 12n] }));
    expect(zero.risco).toBe('baixo');
    expect(zero.lina).toContain('remove a permissão');
    const unowned = call(ADDR.ARTE, encodeFunctionData({ abi, functionName: 'approve', args: [ADDR.UNKNOWN, 99n] }));
    expect(unowned.falharia).toBe(true);
    expect(unowned.lina).toContain('falharia na rede');
  });

  it('typedData size cap applies as string and as object; body cap has its own message', () => {
    const big = permitTyped(ADDR.SPENDER, '1');
    big.domain.name = 'x'.repeat(20_001);
    for (const typedData of [big, JSON.stringify(big)]) {
      const p = parseTxRequest(JSON.stringify({ typedData }));
      expect(p.ok).toBe(false);
      if (!p.ok) expect(p.erro).toContain('20000');
    }
    const p = parseTxRequest(JSON.stringify({ para: ADDR.USDC, data: '0x', x: 'y'.repeat(70_000) }));
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.erro).toBe(MSG_BODY_TOO_LARGE);
  });

  it('mintQuota on official contract → baixo and adds balance; on unknown contract → atencao', () => {
    const off = call(ADDR.AURX, encodeFunctionData({ abi, functionName: 'mintQuota', args: [aurx('100')] }));
    expect(off.kind).toBe('emissao_cota');
    expect(off.risco).toBe('baixo');
    expect(off.efeitos).toEqual([{ ativo: 'AURX', tipo: 'saldo', antes: '300 AURX', depois: '400 AURX' }]);
    expect(off.lina).toContain('sem conceder permissão de gasto a terceiros');

    const unk = call(ADDR.UNKNOWN, encodeFunctionData({ abi, functionName: 'mintQuota', args: [aurx('100')] }));
    expect(unk.kind).toBe('emissao_cota');
    expect(unk.risco).toBe('atencao');
    expect(unk.lina).toContain('não consta no registro oficial');
  });
});
