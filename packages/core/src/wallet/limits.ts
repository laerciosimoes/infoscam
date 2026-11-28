/** Spec: hex data and typed data are capped at 20,000 characters. Dependency-free so the browser can import it. */
export const MAX_TX_DATA_CHARS = 20_000;
/** Raw body cap in UTF-8 bytes (the data cap plus JSON envelope and escaping headroom). */
export const MAX_TX_BODY_BYTES = 64 * 1024;
