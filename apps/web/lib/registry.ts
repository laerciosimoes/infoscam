import type { SignedRegistry } from '@pegafraude/core';
import payload from '../../../registry/registro.json';
import signature from '../../../registry/registro.sig.json';

/** The committed registry exactly as signed. Untrusted until verifyRegistry() says otherwise. */
export function getSignedRegistry(): SignedRegistry {
  // Deep copy so no caller can mutate the module-level JSON.
  return structuredClone({ payload, signature });
}
