/**
 * CNPJ helpers. Supports the numeric format and the alphanumeric format used by the
 * Receita Federal since July 2026: 12 chars [0-9A-Z] + 2 numeric check digits, where each
 * char's value is its char code − 48 (so '0'..'9' → 0..9, 'A' → 17, ...).
 */

/** Uppercases and strips punctuation/whitespace, keeping only [0-9A-Z]. */
export function cnpjChars(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

const CNPJ_SHAPE = /^[0-9A-Z]{12}\d{2}$/;

function checkDigit(base: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += (base.charCodeAt(i) - 48) * (weights[i] ?? 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Validates a numeric or alphanumeric CNPJ (punctuation and lowercase allowed) by its check digits. */
export function isValidCnpj(input: string): boolean {
  const c = cnpjChars(input);
  if (!CNPJ_SHAPE.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const d1 = checkDigit(c.slice(0, 12), W1);
  const d2 = checkDigit(c.slice(0, 12) + String(d1), W2);
  return c.endsWith(`${d1}${d2}`);
}

/** Formats 14 normalized chars as 12.345.678/0001-95 (or 12.ABC.345/01DE-35). */
export function formatCnpj(chars: string): string {
  return chars.replace(/^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}
