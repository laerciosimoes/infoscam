import { z } from 'zod';

export const MAX_INPUT_CHARS = 5000;
/** Raw body cap in UTF-8 bytes: worst-case JSON escaping of MAX_INPUT_CHARS plus the envelope. */
export const MAX_BODY_BYTES = 64 * 1024;
const MSG_BAD_JSON = 'envie um JSON válido no formato {"entrada": "..."}';
const MSG_TOO_LONG = `a entrada pode ter no máximo ${MAX_INPUT_CHARS} caracteres`;

/** UTF-8 byte length of a string. */
export function utf8ByteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

const bodySchema = z.object({
  entrada: z
    .string({ error: 'o campo "entrada" deve ser um texto' })
    .trim()
    .min(1, 'cole um link, CNPJ, chave Pix, carteira, código ou mensagem')
    .max(MAX_INPUT_CHARS, MSG_TOO_LONG),
  simularRegistro: z.enum(['expirado', 'adulterado']).optional(),
});

export type ParsedRequest =
  | { ok: true; entrada: string; simularRegistro?: 'expirado' | 'adulterado' }
  | { ok: false; erro: string };

/** Validates the raw body of POST /api/verificar. Errors are user-facing Portuguese messages. */
export function parseVerifyRequest(raw: string): ParsedRequest {
  if (utf8ByteLength(raw) > MAX_BODY_BYTES) {
    return { ok: false, erro: MSG_TOO_LONG };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, erro: MSG_BAD_JSON };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { ok: false, erro: MSG_BAD_JSON };
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? 'requisição inválida' };
  return parsed.data.simularRegistro
    ? { ok: true, entrada: parsed.data.entrada, simularRegistro: parsed.data.simularRegistro }
    : { ok: true, entrada: parsed.data.entrada };
}
