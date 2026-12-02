/**
 * Pinned trust root. The browser and the server only accept registries signed by
 * this key and at least PINNED_MIN_VERSION (anti-rollback); a key served next to
 * the registry is never trusted.
 */
export const PINNED_KID = 'is-demo-2026-12';
export const PINNED_PUBLIC_KEY_HEX = '1b84e156b2a62fdc27bcf6a3051de49509edee1017e8d5b5a7534b738b24b6c7';
export const PINNED_MIN_VERSION = 3;

/**
 * Key ids that must never be trusted again (leaked or retired signing keys). A registry signed with
 * one of them is reported as `revoked_key`, even before the signature is checked. Rotating after a
 * leak: generate a new pair, pin it above, move the old kid here, re-sign and deploy.
 * 'pf-demo-2026-10-vazada' is fictitious: it exists so the demo and the tests can show a revoked key.
 */
export const REVOKED_KIDS: readonly string[] = ['pf-demo-2026-10-vazada'];
