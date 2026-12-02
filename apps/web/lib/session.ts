import { parseSessionSecret } from '@pegafraude/core';

let warned = false;

/**
 * INFOSCAM_SESSION_SECRET (or legacy PEGAFRAUDE_SESSION_SECRET) in hex, >= 32 bytes.
 * Parsed on every call so a rotated env is picked up.
 * Missing or invalid -> null: live session codes fail closed (NAO_FOI_POSSIVEL_CONFIRMAR).
 */
export function getSessionSecret(): Uint8Array | null {
  const raw = process.env.INFOSCAM_SESSION_SECRET ?? process.env.PEGAFRAUDE_SESSION_SECRET;
  const secret = parseSessionSecret(raw);
  if (!secret && !warned) {
    warned = true;
    console.error('[sessao] INFOSCAM_SESSION_SECRET missing or invalid (hex, >= 32 bytes): live session codes cannot be confirmed');
  }
  return secret;
}
