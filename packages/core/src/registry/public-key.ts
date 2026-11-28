/**
 * Pinned trust root. The browser and the server only accept registries signed by
 * this key; a key served next to the registry is never trusted. Rotating the key
 * means changing this file on purpose (and re-signing the registry).
 */
export const PINNED_KID = 'pf-demo-2026-11';
export const PINNED_PUBLIC_KEY_HEX = '3cb157ee839250833e34cfb3ba3ab533dad974f360c022a3d4c83499ea9fdc7b';
