/**
 * LGPD masking for anything that goes into the Sentinel event log. Event details are written by
 * the server (never the raw input), but every detail still passes through here so a CPF, CNPJ or
 * e-mail can never reach the log or /sentinel in clear.
 */

export const MAX_DETALHE_CHARS = 160;

const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
// CNPJ before CPF: a 14-digit run must not be half-masked as an 11-digit CPF.
const CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return `${user.charAt(0)}***@${domain}`;
}

/** "12.345.678/0001-90" → "12.***.***\/****-90"; "123.456.789-09" → "***.***.***-09"; "ana@x.com" → "a***@x.com". */
export function maskPii(text: string): string {
  return text
    .replace(EMAIL, maskEmail)
    .replace(CNPJ, (m) => {
      const d = m.replace(/\D/g, '');
      return `${d.slice(0, 2)}.***.***/****-${d.slice(12)}`;
    })
    .replace(CPF, (m) => `***.***.***-${m.replace(/\D/g, '').slice(9)}`);
}

/** Masked, single-line, bounded detail text for an event. */
export function safeDetalhe(text: string): string {
  const one = maskPii(text).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return one.length > MAX_DETALHE_CHARS ? `${one.slice(0, MAX_DETALHE_CHARS - 1)}…` : one;
}
