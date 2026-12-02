/**
 * Pinned trust root. The browser and the server only accept registries signed by
 * this key and at least PINNED_MIN_VERSION (anti-rollback); a key served next to
 * the registry is never trusted.
 */
export const PINNED_KID = 'is-demo-2026-12';
export const PINNED_PUBLIC_KEY_HEX = '563d5ed595f2afb735a58ba742a7e64d2b61089374f8029f6a6a473499ef94bc';
export const PINNED_MIN_VERSION = 3;
