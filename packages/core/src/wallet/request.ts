import { validateTypedData, type Hex } from 'viem';
import { z } from 'zod';
import type { TxInput, TypedDataInput } from './decode';
import { checkAddress } from './format';
import { MAX_TX_BODY_BYTES, MAX_TX_DATA_CHARS } from './limits';
import { REDES_REAIS } from './live-world';

export { MAX_TX_BODY_BYTES, MAX_TX_DATA_CHARS };

const MSG_BAD_JSON =
  'envie um JSON válido: {"rede": "sepolia", "para": "0x…", "data": "0x…", "valor": "0"} ou {"typedData": {...}}';
const MSG_TOO_LONG = `os dados podem ter no máximo ${MAX_TX_DATA_CHARS} caracteres`;
/** Message for the raw body cap (bytes), distinct from the data-length cap (characters). */
export const MSG_BODY_TOO_LARGE = `a requisição é grande demais (máx. ${MAX_TX_BODY_BYTES / 1024} KB)`;

const address = (campo: string) =>
  z.string({ error: `o campo "${campo}" deve ser um endereço 0x…` }).trim().superRefine((v, ctx) => {
    const c = checkAddress(v);
    if (c === 'formato') ctx.addIssue({ code: 'custom', message: `o campo "${campo}" deve ser um endereço: 0x seguido de 40 dígitos hexadecimais` });
    if (c === 'checksum') ctx.addIssue({ code: 'custom', message: `o endereço em "${campo}" mistura maiúsculas e minúsculas que não conferem (checksum inválido); confira se foi copiado certo` });
  });

const rede = z
  .enum(REDES_REAIS, { error: `rede não suportada; use uma destas: ${REDES_REAIS.join(', ')}` })
  .optional()
  .default('sepolia');

/** The user's own wallet: when present, balances and permissions are read from the real chain. */
const carteira = address('carteira').optional();

const hexData = z
  .string({ error: 'o campo "data" deve ser um texto hexadecimal 0x…' })
  .trim()
  .max(MAX_TX_DATA_CHARS, MSG_TOO_LONG)
  .transform((s) => (s === '' ? '0x' : s))
  .refine((s) => /^0x([0-9a-fA-F]{2})*$/.test(s), 'o campo "data" deve ser hexadecimal (0x…) com um número par de dígitos');

const valor = z
  .union([z.string(), z.number()], { error: 'o campo "valor" deve ser um número inteiro em wei' })
  .transform((v, ctx) => {
    const s = String(v).trim();
    if (!/^(0x[0-9a-fA-F]{1,64}|\d{1,78})$/.test(s)) {
      ctx.addIssue({ code: 'custom', message: 'o campo "valor" deve ser um número inteiro em wei (decimal ou 0x…)' });
      return z.NEVER;
    }
    const n = BigInt(s);
    if (n >= 2n ** 256n) {
      ctx.addIssue({ code: 'custom', message: 'o campo "valor" é grande demais' });
      return z.NEVER;
    }
    return n;
  });

const callSchema = z.object({
  rede,
  carteira,
  para: address('para'),
  data: hexData.optional().default('0x'),
  valor: valor.optional().default(0n),
});

const typedDataSchema = z.object({
  domain: z.record(z.string(), z.unknown(), { error: 'typedData.domain deve ser um objeto' }),
  types: z.record(z.string(), z.array(z.object({ name: z.string(), type: z.string() })), { error: 'typedData.types deve listar os campos de cada tipo' }),
  primaryType: z.string({ error: 'typedData.primaryType é obrigatório' }).min(1, 'typedData.primaryType é obrigatório').max(100),
  message: z.record(z.string(), z.unknown(), { error: 'typedData.message deve ser um objeto' }),
});

const signatureSchema = z.object({
  rede,
  carteira,
  typedData: z.union([z.string().max(MAX_TX_DATA_CHARS, MSG_TOO_LONG), z.record(z.string(), z.unknown())], {
    error: 'o campo "typedData" deve ser o JSON EIP-712 da assinatura',
  }),
});

export type ParsedTxRequest = { ok: true; input: TxInput; carteira: string | null } | { ok: false; erro: string };

export const MSG_REDE_SEM_CARTEIRA =
  'a demonstração com carteira fictícia só roda na rede de teste "sepolia"; para outra rede, informe o endereço da sua carteira em "carteira"';

/** Lowercases every well-formed address string so viem's strict checksum check matches our rule. */
function normalizeAddresses(v: unknown, depth = 0): unknown {
  if (depth > 8) return v;
  if (typeof v === 'string') return checkAddress(v) === 'ok' ? v.toLowerCase() : v;
  if (Array.isArray(v)) return v.map((x) => normalizeAddresses(x, depth + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, normalizeAddresses(x, depth + 1)]));
  return v;
}

function firstIssue(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'requisição inválida';
}

/** Validates the raw body of POST /api/transacao/decodificar. Errors are user-facing Portuguese messages. */
export function parseTxRequest(raw: string): ParsedTxRequest {
  if (new TextEncoder().encode(raw).length > MAX_TX_BODY_BYTES) return { ok: false, erro: MSG_BODY_TOO_LARGE };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, erro: MSG_BAD_JSON };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, erro: MSG_BAD_JSON };

  if ('typedData' in json) {
    const s = signatureSchema.safeParse(json);
    if (!s.success) return { ok: false, erro: firstIssue(s.error) };
    let td: unknown = s.data.typedData;
    if (typeof td === 'string') {
      try {
        td = JSON.parse(td);
      } catch {
        return { ok: false, erro: 'o campo "typedData" não é um JSON válido' };
      }
    } else if (JSON.stringify(td).length > MAX_TX_DATA_CHARS) {
      return { ok: false, erro: MSG_TOO_LONG };
    }
    const t = typedDataSchema.safeParse(td);
    if (!t.success) return { ok: false, erro: firstIssue(t.error) };
    const typedData = normalizeAddresses(t.data) as TypedDataInput;
    if (!typedData.types[typedData.primaryType]) {
      return { ok: false, erro: `typedData.types não define o tipo principal "${typedData.primaryType.slice(0, 64)}"` };
    }
    try {
      validateTypedData(typedData as Parameters<typeof validateTypedData>[0]);
    } catch {
      return { ok: false, erro: 'dados de assinatura EIP-712 inválidos: os tipos e os valores não conferem' };
    }
    if (s.data.rede !== 'sepolia' && !s.data.carteira) return { ok: false, erro: MSG_REDE_SEM_CARTEIRA };
    return { ok: true, input: { modo: 'assinatura', rede: s.data.rede, typedData }, carteira: s.data.carteira?.toLowerCase() ?? null };
  }

  const c = callSchema.safeParse(json);
  if (!c.success) return { ok: false, erro: firstIssue(c.error) };
  if (c.data.rede !== 'sepolia' && !c.data.carteira) return { ok: false, erro: MSG_REDE_SEM_CARTEIRA };
  return {
    ok: true,
    input: { modo: 'chamada', rede: c.data.rede, para: c.data.para, data: c.data.data as Hex, valor: c.data.valor },
    carteira: c.data.carteira?.toLowerCase() ?? null,
  };
}
