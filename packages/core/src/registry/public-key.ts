/**
 * Pinned trust root. The browser and the server only accept registries signed by
 * this key; a key served next to the registry is never trusted. Rotating the key
 * means changing this file on purpose (and re-signing the registry).
 */
export const PINNED_KID = 'pf-demo-2026-11';
export const PINNED_PUBLIC_KEY_HEX = '3cb157ee839250833e34cfb3ba3ab533dad974f360c022a3d4c83499ea9fdc7b';

/**
 * Key ids that must never be trusted again (leaked or retired signing keys). A registry signed with
 * one of them is reported as `revoked_key`, even before the signature is checked. Rotating after a
 * leak: generate a new pair, pin it above, move the old kid here, re-sign and deploy.
 */
/** 'pf-demo-2026-10-vazada' is fictitious: it exists so the demo and the tests can show a revoked key. */
export const REVOKED_KIDS: readonly string[] = ['pf-demo-2026-10-vazada'];
