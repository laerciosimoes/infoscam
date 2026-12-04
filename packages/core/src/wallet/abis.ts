import { parseAbiItem, toFunctionSelector, type AbiFunction } from 'viem';

/**
 * Minimal ABIs for the calls a scam usually needs: move tokens, or get permission to move them.
 * Decoding goes by 4-byte selector first; note that ERC-20 and ERC-721 share the selectors of
 * `approve(address,uint256)` and `transferFrom(address,address,uint256)`; the token list decides
 * which meaning applies.
 */

export type FuncId =
  | 'transfer'
  | 'transferFrom'
  | 'approve'
  | 'increaseAllowance'
  | 'setApprovalForAll'
  | 'safeTransferFrom721'
  | 'safeTransferFrom721Data'
  | 'safeTransferFrom1155'
  | 'safeBatchTransferFrom1155'
  | 'permit'
  | 'permit2Approve'
  | 'mintQuota';

const SIGNATURES: Record<FuncId, string> = {
  transfer: 'function transfer(address to, uint256 amount)',
  transferFrom: 'function transferFrom(address from, address to, uint256 amount)',
  approve: 'function approve(address spender, uint256 amount)',
  increaseAllowance: 'function increaseAllowance(address spender, uint256 addedValue)',
  setApprovalForAll: 'function setApprovalForAll(address operator, bool approved)',
  safeTransferFrom721: 'function safeTransferFrom(address from, address to, uint256 tokenId)',
  safeTransferFrom721Data: 'function safeTransferFrom(address from, address to, uint256 tokenId, bytes data)',
  safeTransferFrom1155: 'function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)',
  safeBatchTransferFrom1155: 'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)',
  /** EIP-2612 permit submitted on-chain (the signature is already inside the call). */
  permit: 'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
  permit2Approve: 'function approve(address token, address spender, uint160 amount, uint48 expiration)',
  mintQuota: 'function mintQuota(uint256 amount)',
};

export interface KnownFunction {
  id: FuncId;
  abi: AbiFunction;
  selector: `0x${string}`;
  /** Human-readable signature shown to the investor, e.g. "approve(address spender, uint256 amount)". */
  assinatura: string;
}

export const FUNCTIONS: Record<FuncId, KnownFunction> = Object.fromEntries(
  (Object.entries(SIGNATURES) as [FuncId, string][]).map(([id, sig]) => {
    const abi = parseAbiItem(sig) as AbiFunction;
    return [id, { id, abi, selector: toFunctionSelector(abi), assinatura: sig.replace(/^function /, '') }];
  }),
) as Record<FuncId, KnownFunction>;

/** Selector → candidate functions (more than one when the same selector means different things). */
export const BY_SELECTOR = new Map<string, KnownFunction[]>();
for (const f of Object.values(FUNCTIONS)) {
  const list = BY_SELECTOR.get(f.selector) ?? [];
  list.push(f);
  BY_SELECTOR.set(f.selector, list);
}

/** EIP-712 struct field list: [name, type] in declared order (the order is part of the signed hash). */
export type StructFields = readonly (readonly [string, string])[];

export interface TypedSchema {
  /** Variant name used by the decoder. */
  variante: 'eip2612' | 'dai' | 'permitSingle' | 'permitBatch' | 'transfer' | 'batchTransfer';
  fields: StructFields;
  /** Referenced structs that must also match exactly. */
  sub: Record<string, StructFields>;
  /** Permit2 witness variants: one extra trailing field whose type is a struct declared in `types`. */
  witness?: boolean;
}

const EIP2612: StructFields = [['owner', 'address'], ['spender', 'address'], ['value', 'uint256'], ['nonce', 'uint256'], ['deadline', 'uint256']];
const DAI: StructFields = [['holder', 'address'], ['spender', 'address'], ['nonce', 'uint256'], ['expiry', 'uint256'], ['allowed', 'bool']];
const PERMIT_DETAILS: StructFields = [['token', 'address'], ['amount', 'uint160'], ['expiration', 'uint48'], ['nonce', 'uint48']];
const TOKEN_PERMISSIONS: StructFields = [['token', 'address'], ['amount', 'uint256']];
const transferFields = (permitted: string): StructFields => [['permitted', permitted], ['spender', 'address'], ['nonce', 'uint256'], ['deadline', 'uint256']];

/** Standard structs of the EIP-712 permissions we decode (EIP-2612, DAI, Permit2 AllowanceTransfer and SignatureTransfer). */
export const TYPED_SCHEMAS: Record<string, TypedSchema[]> = {
  Permit: [
    { variante: 'eip2612', fields: EIP2612, sub: {} },
    { variante: 'dai', fields: DAI, sub: {} },
  ],
  PermitSingle: [{ variante: 'permitSingle', fields: [['details', 'PermitDetails'], ['spender', 'address'], ['sigDeadline', 'uint256']], sub: { PermitDetails: PERMIT_DETAILS } }],
  PermitBatch: [{ variante: 'permitBatch', fields: [['details', 'PermitDetails[]'], ['spender', 'address'], ['sigDeadline', 'uint256']], sub: { PermitDetails: PERMIT_DETAILS } }],
  PermitTransferFrom: [{ variante: 'transfer', fields: transferFields('TokenPermissions'), sub: { TokenPermissions: TOKEN_PERMISSIONS } }],
  PermitBatchTransferFrom: [{ variante: 'batchTransfer', fields: transferFields('TokenPermissions[]'), sub: { TokenPermissions: TOKEN_PERMISSIONS } }],
  PermitWitnessTransferFrom: [{ variante: 'transfer', fields: transferFields('TokenPermissions'), sub: { TokenPermissions: TOKEN_PERMISSIONS }, witness: true }],
  PermitBatchWitnessTransferFrom: [{ variante: 'batchTransfer', fields: transferFields('TokenPermissions[]'), sub: { TokenPermissions: TOKEN_PERMISSIONS }, witness: true }],
};
