import { parseSessionSecret } from '@pegafraude/core';

let warned = false;

/**
 * PEGAFRAUDE_SESSION_SECRET (hex, ≥ 32 bytes), parsed on every call so a rotated env is picked up.
 * Missing or invalid → null: live session codes fail closed (NAO_FOI_POSSIVEL_CONFIRMAR).
 */
export function getSessionSecret(): Uint8Array | null {
  const secret = parseSessionSecret(process.env.PEGAFRAUDE_SESSION_SECRET);
  if (!secret && !warned) {
    warned = true;
    console.error('[sessao] PEGAFRAUDE_SESSION_SECRET missing or invalid (hex, >= 32 bytes): live session codes cannot be confirmed');
  }
  return secret;
}
