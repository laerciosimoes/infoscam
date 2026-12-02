/**
 * Pinned trust root. The browser and the server only accept registries signed by
 * this key and at least PINNED_MIN_VERSION (anti-rollback); a key served next to
 * the registry is never trusted.
 */
export const PINNED_KID = 'is-demo-2026-12';
export const PINNED_PUBLIC_KEY_HEX = '1b84e156b2a62fdc27bcf6a3051de49509edee1017e8d5b5a7534b738b24b6c7';
export const PINNED_MIN_VERSION = 3;
