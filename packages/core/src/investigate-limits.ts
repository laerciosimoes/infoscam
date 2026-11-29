/**
 * Limits and input masks of the analyst view (/investigacao, POST /api/investigar). Dependency-free
 * (only the CNPJ check-digit helpers) so the browser can import it as @pegafraude/core/investigacao.
 */
import { canonicalize } from './canonical';
import { cnpjChars, isValidCnpj } from './detect/cnpj';

/** Each form field (url, cnpj, pix, telefone) is capped at 2,000 characters. */
export const MAX_CAMPO_CHARS = 2000;
/** Raw body cap in UTF-8 bytes: 4 fields of 2,000 multibyte chars plus JSON escaping fit. */
export const MAX_INVESTIGAR_BODY_BYTES = 32 * 1024;

export const MSG_CAMPO_VAZIO = 'informe ao menos um campo';
export const MSG_SO_TELEFONE = 'informe a URL, o CNPJ ou o Pix (o telefone sozinho não é conferido)';
export const MSG_CAMPO_LONGO = `cada campo pode ter no máximo ${MAX_CAMPO_CHARS} caracteres`;
export const MSG_CORPO_GRANDE = `a requisição pode ter no máximo ${MAX_INVESTIGAR_BODY_BYTES / 1024} KiB`;
export const NOTA_TELEFONE = 'não conferido nesta demo (sem base de denúncias)';

/** Progressive CNPJ mask ("12.345.678/0001-95", alphanumeric base allowed). */
export function maskCnpjInput(input: string): string {
  const c = cnpjChars(input).slice(0, 14);
  const parts = [c.slice(0, 2), c.slice(2, 5), c.slice(5, 8), c.slice(8, 12), c.slice(12, 14)];
  let out = parts[0] ?? '';
  if (parts[1]) out += `.${parts[1]}`;
  if (parts[2]) out += `.${parts[2]}`;
  if (parts[3]) out += `/${parts[3]}`;
  if (parts[4]) out += `-${parts[4]}`;
  return out;
}

/** Progressive Brazilian phone mask ("(11) 91234-5678" or "(11) 1234-5678"). */
export function maskTelefoneInput(input: string): string {
  let d = input.replace(/\D/g, '');
  // "+55 11 91234-5678" and "0 11 ..." (trunk prefix): keep only DDD + number.
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.replace(/^0+/, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = d.length === 11 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** Inline form hint: a complete CNPJ whose check digits do not match. Never blocks the request. */
export function cnpjDigitosInvalidos(input: string): boolean {
  const c = cnpjChars(input);
  return c.length === 14 && !isValidCnpj(c);
}

/**
 * The exact text the audit fingerprint is computed over: the canonical JSON of the report without
 * auditoria.sha256. SHA-256 of these UTF-8 bytes must equal auditoria.sha256 (anyone can recompute).
 */
export function laudoCanonico(result: { auditoria: object }): string {
  const { sha256: _omit, ...auditoria } = result.auditoria as { sha256?: unknown };
  return canonicalize({ ...result, auditoria });
}
